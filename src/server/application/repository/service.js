// SPDX-License-Identifier: Apache-2.0
// What the API does with the repository, whatever keeps it (a port: list, get, put and delete of dictionaries and
// registry files): a dictionary's key and kind checked, a dictionary brought to version 3 before it is kept, and a new
// shape applied strictly (domain/dictionary's reshapeStrict), refused with the values it would lose.

import { upgrade } from "../../../page/domain/glossary/index.js";
import { reshapeStrict } from "../../domain/dictionary/index.js";
import { ConflictError, NotFoundError, ShapeError } from "../../domain/errors/index.js";
import { REGISTRY_KINDS } from "../../domain/registry/index.js";

const KEY = /^[A-Za-z0-9._~-]{1,128}$/;

/**
 * @param {{ listDictionaries: Function, getDictionary: Function, putDictionary: Function, deleteDictionary: Function, getRegistry: Function, putRegistry: Function, deleteRegistry: Function }} repo
 */
export function repositoryService(repo) {
  const key = (k) => { if (!KEY.test(String(k || ""))) throw new ShapeError("a dictionary's key is letters, digits and . _ ~ - (at most 128)"); return k; };
  const kind = (k) => { if (!REGISTRY_KINDS.includes(k)) throw new NotFoundError("no registry file of the kind " + k); return k; };
  return {
    listDictionaries: () => repo.listDictionaries(),
    async getDictionary(k) {
      const got = await repo.getDictionary(key(k));
      if (!got) throw new NotFoundError("no dictionary " + k);
      return got;
    },
    /** A dictionary kept whole, at the revision it was read at (null for a new one). */
    putDictionary(k, dict, revision) {
      if (!dict || typeof dict !== "object") throw new ShapeError("no dictionary in the request");
      const d = upgrade({ ...dict, id: key(k) });
      return repo.putDictionary(d, revision ?? null);
    },
    /** A new shape for a kept dictionary: its values cast where nothing is lost, else the values listed (409). */
    async putShape(k, shape, revision, now = Date.now()) {
      if (!shape || typeof shape !== "object" || !Array.isArray(shape.levels) || !Array.isArray(shape.fields)) throw new ShapeError("a shape has levels and fields");
      const got = await repo.getDictionary(key(k));
      if (!got) throw new NotFoundError("no dictionary " + k);
      if (revision !== undefined && revision !== null && Number(revision) !== got.revision) throw new ConflictError("the dictionary was changed since it was read", { revision: got.revision });
      const { dict, rejected } = reshapeStrict(got.dictionary, shape, now);
      if (rejected.length) throw new ConflictError("the new shape would lose values; nothing was changed", { rejected: rejected.slice(0, 200), count: rejected.length });
      return repo.putDictionary(dict, got.revision);
    },
    async deleteDictionary(k) { if (!(await repo.deleteDictionary(key(k)))) throw new NotFoundError("no dictionary " + k); },
    getRegistry: (k) => repo.getRegistry(kind(k)),
    putRegistry(k, name, text) {
      if (typeof text !== "string") throw new ShapeError("a registry file is sent as its text");
      return repo.putRegistry(kind(k), name, text);
    },
    deleteRegistry: (k) => repo.deleteRegistry(kind(k)),
  };
}
