// SPDX-License-Identifier: Apache-2.0
// What the page keeps: the dictionaries and registry files (in this browser, or by fuzzydocs's server when it serves the
// page), and the folder read (always in this browser). Other modules import from here only.

export { dictionaryStore } from "./dictionaries.js";

export { folderStore } from "./folder.js";
export { registryStore } from "./registry.js";
export { repositoryStores, serverReady } from "./server.js";
