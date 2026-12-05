import assert from "node:assert/strict";
import {
  SHOWROOM_PREFERENCES_STORAGE_KEY,
  clearShowroomPreferences,
  readShowroomPreferences,
  writeShowroomPreferences,
} from "../src/navigation/showroom-preferences.js";

const storage = new Map();
globalThis.localStorage = {
  getItem(key) {
    return storage.has(key) ? storage.get(key) : null;
  },
  setItem(key, value) {
    storage.set(key, String(value));
  },
  removeItem(key) {
    storage.delete(key);
  },
};

clearShowroomPreferences();
assert.deepEqual(readShowroomPreferences(), {});

writeShowroomPreferences({
  showroomSkin: "product-studio",
  stageSurface: "soft-grey",
  visualPreset: "crisp-showcase",
  shotId: "hero",
  ignored: "not-persisted",
});
assert.deepEqual(readShowroomPreferences(), {
  showroomSkin: "product-studio",
  stageSurface: "soft-grey",
  visualPreset: "crisp-showcase",
  shotId: "hero",
});

writeShowroomPreferences({ visualPreset: null, shotId: "front" });
assert.deepEqual(readShowroomPreferences(), {
  showroomSkin: "product-studio",
  stageSurface: "soft-grey",
  shotId: "front",
});

writeShowroomPreferences({ showroomSkin: null, stageSurface: null, shotId: null });
assert.deepEqual(readShowroomPreferences(), {});
assert.equal(storage.has(SHOWROOM_PREFERENCES_STORAGE_KEY), false);

storage.set(SHOWROOM_PREFERENCES_STORAGE_KEY, "{broken");
assert.deepEqual(readShowroomPreferences(), {});

clearShowroomPreferences();
assert.deepEqual(readShowroomPreferences(), {});
console.log("showroom_preferences: ok");
