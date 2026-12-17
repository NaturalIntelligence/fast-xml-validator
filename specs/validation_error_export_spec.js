"use strict";

import { createRequire } from "module";
import { SyntaxValidator, ValidationError } from "../src/fxv.js";

const require = createRequire(import.meta.url);

describe("ValidationError export", function () {
  it("is exported from the ESM entry point and is the thrown error class", function () {
    expect(typeof ValidationError).toBe("function");

    let caught;
    try {
      SyntaxValidator.validate("<a><b></a>");
    } catch (error) {
      caught = error;
    }

    expect(caught instanceof ValidationError).toBeTrue();
    expect(caught.name).toBe("ValidationError");
  });

  it("is exported from the CommonJS bundle", function () {
    const fxv = require("../lib/fxv.cjs");

    expect(typeof fxv.ValidationError).toBe("function");

    let caught;
    try {
      fxv.SyntaxValidator.validate("<a><b></a>");
    } catch (error) {
      caught = error;
    }

    expect(caught instanceof fxv.ValidationError).toBeTrue();
  });
});
