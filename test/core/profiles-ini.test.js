"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const profilesIni = require("../../src/core/profiles-ini.uc.js");

test("parses a standard profiles.ini", () => {
  const content = `[Profile0]
Name=zen
IsRelative=1
Path=Profiles/ab12cd34.zen
Default=1

[Profile1]
Name=work
IsRelative=1
Path=Profiles/ef56gh78.work
`;
  const profiles = profilesIni.parseProfilesIni(content);

  assert.equal(profiles.length, 2);
  assert.deepEqual(profiles[0], {
    id: "Profiles/ab12cd34.zen",
    name: "zen",
    path: "Profiles/ab12cd34.zen",
    isDefault: true,
  });
  assert.deepEqual(profiles[1], {
    id: "Profiles/ef56gh78.work",
    name: "work",
    path: "Profiles/ef56gh78.work",
    isDefault: false,
  });
});

test("ignores sections that are not profiles", () => {
  const content = `[General]
StartWithLastProfile=1

[Profile0]
Name=zen
Path=Profiles/abc.zen

[InstallABCDEF]
Default=Profiles/abc.zen
`;
  const profiles = profilesIni.parseProfilesIni(content);
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].name, "zen");
});

test("tolerates a profile entry missing optional keys", () => {
  const profiles = profilesIni.parseProfilesIni("[Profile0]\nIsRelative=1\n");
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].name, "Unknown");
  assert.equal(profiles[0].path, "");
  assert.equal(profiles[0].id, "");
  assert.equal(profiles[0].isDefault, false);
});

test("an empty document yields no profiles", () => {
  assert.deepEqual(profilesIni.parseProfilesIni(""), []);
  assert.deepEqual(profilesIni.parseProfilesIni("\r\n  \r\n"), []);
});

test("handles CRLF, comments, whitespace, and blank lines", () => {
  const content = [
    "; comment",
    "# another comment",
    "  [Profile0]  ",
    "  Name = My Profile  ",
    "  Path = Profiles/abc.zen  ",
    "  Default = 1  ",
    "",
    "[ProfileFoo]",
    "Name=ignored",
    "Path=Profiles/ignored",
  ].join("\r\n");

  const profiles = profilesIni.parseProfilesIni(content);
  assert.equal(profiles.length, 1);
  assert.deepEqual(profiles[0], {
    id: "Profiles/abc.zen",
    name: "My Profile",
    path: "Profiles/abc.zen",
    isDefault: true,
  });
});

test("findNextProfileN starts at zero", () => {
  assert.equal(profilesIni.findNextProfileN(""), 0);
});

test("findNextProfileN continues after the highest", () => {
  const content = `[Profile0]
Name=a
Path=Profiles/a

[Profile3]
Name=b
Path=Profiles/b

[InstallXYZ]
Default=Profiles/a

[ProfileFoo]
Name=ignored
`;
  assert.equal(profilesIni.findNextProfileN(content), 4);
});
