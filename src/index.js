import { SocketClient as socket } from "@cocreate/socket";

// const cacheName = "dynamic-v2"
const cacheBtn = document.getElementById("cacheBtn");

/**
 *
 * @public
 * @environment client
 */
function putFile(cacheName, data) {
	if (!data.name || !data.pathname || !data.src || !data["content-type"])
		return;

	caches.open(cacheName).then((cache) => {
		cache.keys().then((keys) => {
			let urls = new Map();
			for (const key of keys) {
				const url = new URL(key.url);
				if (
					url.pathname === data.pathname ||
					(url.pathname === "/" && data.pathname === "/index.html") ||
					(data.pathname.endsWith("/index.html") &&
						url.pathname + "index.html" === data.pathname) ||
					(data.pathname.endsWith("/index.html") &&
						!data.pathname.endsWith("/") &&
						url.pathname + "/index.html" === data.pathname)
				) {
					if (
						!data.host ||
						data.host.includes("*") ||
						data.host.some((host) => url.origin.includes(host))
					)
						urls.set(key.url, true);
				}
			}

			if (!urls.size) return;

			for (let fileUrl of urls.keys()) {
				// Create a Response object with the new file data
				let modifiedOn = data.updated || data.created;
				modifiedOn = modifiedOn.on || modifiedOn.on;

				let source = data.src;
				if (/^[A-Za-z0-9+/]+[=]{0,2}$/.test(source)) {
					source = source.replace(
						/^data:image\/(png|jpeg|jpg);base64,/,
						""
					);
					source = atob(source);
					const binaryData = new Uint8Array(source.length);

					for (let i = 0; i < source.length; i++) {
						binaryData[i] = source.charCodeAt(i);
					}

					source = new Blob([binaryData], {
						type: data["content-type"]
					});
				}

				const fileResponse = new Response(source, {
					headers: {
						"Content-Type": data["content-type"],
						organization: data.organizationId,
						"Last-Modified": modifiedOn
					}
				});

				// Update the cache with the new version (or add it if not in the cache)
				cache
					.put(fileUrl, fileResponse)
					.then(() => {
						// console.log('Cache updated: ', fileUrl, modifiedOn)
					})
					.catch((error) => {
						console.error(`Cache update error: ${error}`);
					});
			}
		});
	});
}

/**
 *
 * @public
 * @environment client
 */
function deleteCache(cacheName) {
	if ("serviceWorker" in navigator) {
		return caches.delete(cacheName);
	}
}

/**
 *
 * @public
 * @environment client
 */
function deleteFile(cacheName, fileName) {
	if ("serviceWorker" in navigator) {
		caches.open(cacheName).then(function (cache) {
			cache.delete(fileName).then(function (response) {
				return response;
			});
		});
	}
}

if (cacheBtn) {
	cacheBtn.addEventListener("click", function () {
		deleteFile("dynamic-v2", "/CoCreate-modules/pwa/src/index.js");
	});
}

async function fileChange(data) {
	if (window.localStorage.getItem("cache") === "false") return;
	if (data.array !== "files") return;
	if (!data.object || !data.object.length) return;
	if (data.sync) return;

	for (let i = 0; i < data.object.length; i++) {
		// console.log('File change: ', data.execute, data.object[i].$storage, data.object[i].name, 'isSync: ', data.isSync, data.object.length)
		const change = data.object[i];
		if (data.execute === 'db.object.update' && (change.$set || change.$unset)) {
			const paths = [...Object.keys(change.$set || {}), ...Object.keys(change.$unset || {})];
			if (!paths.some(path => ['src', 'name', 'pathname', 'content-type', 'host'].some(key => path === key || path.startsWith(key + '.')))) continue;
			try {
				// Cache storage needs a complete file, not a partial update payload.
				const result = await socket.send({
					execute: 'db.object.read', array: data.array, object: { _id: change._id }, sync: true,
					organizationId: data.organizationId, database: data.database,
					host: data.host, storage: data.storage
				});
				if (result?.success === false || (Array.isArray(result?.error) ? result.error.length : result?.error)) continue;
				for (const file of result?.object || []) putFile('dynamic-v2', file);
			} catch (error) { console.error('Cache file refresh failed:', error); }
		} else putFile("dynamic-v2", change);
	}
}

if ("serviceWorker" in navigator) {
	socket.listen("db.object.create", (data) => fileChange(data));
	socket.listen("db.object.read", (data) => fileChange(data));
	socket.listen("db.object.update", (data) => fileChange(data));
	socket.listen("db.object.delete", (data) => fileChange(data));
}

navigator.serviceWorker.addEventListener("message", (event) => {
	if (event.data.action === "checkCache") {
		for (let file of Object.keys(event.data.returnedFromCache)) {
			const url = new URL(file);
			let pathname = url.pathname;

			let { organization, lastModified } =
				event.data.returnedFromCache[file];
			if (organization && lastModified) {
				if (pathname.endsWith("/")) pathname += "index.html";

				socket
					.send({
						execute: "db.object.read",
						array: "files",
						filter: {
							query: {
								pathname,
								"updated.on": { $gt: lastModified }
							}
						}
					})
					.then((data) => {
						if (data.object && data.object[0]) {
							console.log(
								"Check cache update: ",
								pathname,
								lastModified,
								data.object[0].updated.on
							);
							fileChange(data);
						}
					});
			} else {
				// TODO: handle files not returned by @cocreate/file/server using the files header cache strategy
				// console.log('Send to fetch', { pathname, organization, lastModified })
				// fetch(file)
				//     .then((response) => {
				//         // Handle the response as needed
				//     })
				//     .catch((error) => {
				//         // Handle fetch errors
				//         console.error('Fetch error:', error);
				//     });
			}
		}
	}
});

export default { putFile, deleteFile, deleteCache };

/**
 * CoCreate cache
 *
 * @module cache
 * @environment client
 */
