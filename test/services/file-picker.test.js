"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createFakePlatform } = require("../helpers/fake-platform.js");
const filePickerService = require("../../src/services/file-picker.uc.js");

test("pickImage returns the selected file path and name", async () => {
  const platform = createFakePlatform();
  platform.pickerResult = platform.Ci.nsIFilePicker.returnOK;
  platform.pickerFile = { path: "/tmp/pic.png", leafName: "pic.png" };
  const service = filePickerService.create(platform);
  const browsingContext = { id: "bc" };
  const win = { id: "window", browsingContext };

  const result = await service.pickImage(win);

  assert.deepEqual(result, { path: "/tmp/pic.png", name: "pic.png" });
  assert.equal(platform.pickerCreateCalls, 1);
  assert.equal(platform.lastPicker.initCalls.length, 1);
  assert.equal(platform.lastPicker.initCalls[0].browsingContext, browsingContext);
  assert.equal(platform.lastPicker.initCalls[0].title, "Choose avatar");
  assert.equal(platform.lastPicker.initCalls[0].mode, platform.Ci.nsIFilePicker.modeOpen);
  assert.equal(platform.lastPicker.openCalls, 1);
  assert.deepEqual(platform.lastPicker.filters, [platform.Ci.nsIFilePicker.filterImages]);
});

test("pickImage returns null when the picker is cancelled", async () => {
  const platform = createFakePlatform();
  platform.pickerResult = platform.Ci.nsIFilePicker.returnCancel;
  const service = filePickerService.create(platform);

  assert.equal(await service.pickImage({ browsingContext: {} }), null);
});

test("pickImage returns null when no file is returned", async () => {
  const platform = createFakePlatform();
  platform.pickerResult = platform.Ci.nsIFilePicker.returnOK;
  platform.pickerFile = null;
  const service = filePickerService.create(platform);

  assert.equal(await service.pickImage({ browsingContext: {} }), null);
});

test("pickImage wraps picker errors in a clear message", async () => {
  const platform = createFakePlatform();
  platform.pickerError = new Error("boom");
  const service = filePickerService.create(platform);

  await assert.rejects(
    () => service.pickImage({ browsingContext: {} }),
    { message: "Failed to open file picker: boom" }
  );
});
