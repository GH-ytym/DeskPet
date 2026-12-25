const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("onPetCommand", (fn) =>
  ipcRenderer.on("pet-command", (_, cmd) => fn(cmd)),
);
contextBridge.exposeInMainWorld("desk", (...args) =>
  ipcRenderer.invoke("api", ...args),
);
