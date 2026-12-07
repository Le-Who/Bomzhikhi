module.exports.webpackModules = {
    bomzhikhi: {
        entrypoint: true,
        dependencies: [
            {id: "react"},
            {ext: "common", id: "stores"},
            {ext: "spacepack", id: "spacepack"}
        ]
    }
};
