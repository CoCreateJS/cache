module.exports = {
    "organizationId": "",
    "key": "",
    "host": "",
    "sources": [
        {
            "array": "files",
            "object": {
                "name": "index.html",
                "path": "/docs/cache",
                "pathname": "/docs/cache/index.html",
                "src": "{{./docs/index.html}}",
                "host": [
                    "*"
                ],
                "directory": "cache",
                "content-type": "{{content-type}}",
                "public": "true"
            }
        }
    ]
};