import { test } from "node:test";
import assert from "node:assert/strict";
import { describeError } from "../packages/contracts/src/errors";
import {
  ERROR_HELP,
  errorHelp,
  TRUST_COMMAND,
} from "../packages/extension/src/error-help";
import { PANEL_ACTIONS } from "../packages/extension/src/control-panel-model";

test("an error button leads to a real action for a catalogued code", () => {
  for (const [code, help] of Object.entries(ERROR_HELP)) {
    assert.equal(describeError(new Error(code)).code, code, code);
    assert.ok(
      help === TRUST_COMMAND || PANEL_ACTIONS.includes(help),
      code + " " + help,
    );
  }
  assert.equal(errorHelp("config-missing"), "generateManifest");
  for (const code of ["unexpected-error", "constructor", "__proto__"])
    assert.equal(errorHelp(code), undefined, code);
});
