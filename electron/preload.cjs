const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("buddyAdmin", {
  platform: process.platform,
});
