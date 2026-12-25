"use strict";

import { SyntaxValidator } from "../src/fxv.js";

function expectValid(xml, options = {}) {
  expect(SyntaxValidator.validate(xml, options)).toBe(true);
}

// Helper: assert a ValidationError is thrown with the given message
function expectError(xmlData, expectedMsg, options = {}) {
  let threw = false;
  try {
    SyntaxValidator.validate(xmlData, options);
  } catch (e) {
    threw = true;
    expect(e.message).toBe(expectedMsg);
  }
  expect(threw).toBeTrue();
}

// Helper: assert a ValidationError is thrown with given message, line, and col
function expectErrorAt(xmlData, expectedMsg, expectedLine, expectedCol, options = {}) {
  let threw = false;
  try {
    SyntaxValidator.validate(xmlData, options);
  } catch (e) {
    threw = true;
    expect(e.message).toBe(expectedMsg);
    expect(e.line).toBe(expectedLine);
    expect(e.col).toBe(expectedCol);
  }
  expect(threw).toBeTrue();
}


describe("multiple unclosed tags", () => {

  it("should report an error when two tags are left unclosed", () => {
    // <a> and <b> are both opened but never closed
    expectError(
      `<a><b>`,
      `Invalid '["a","b"]' found.`
    );
  });

  it("should report an error when three tags are left unclosed", () => {
    expectError(
      `<root><parent><child>`,
      `Invalid '["root","parent","child"]' found.`
    );
  });

  it("should include the correct tag names in the error message", () => {
    expectError(
      `<one><two><three>text`,
      `Invalid '["one","two","three"]' found.`
    );
  });

  it("should report error at line 1 col 1", () => {
    expectErrorAt(
      `<a><b>`,
      `Invalid '["a","b"]' found.`,
      1, 1
    );
  });
});

describe("unclosed processing instruction (mid-document)", () => {

  it("should error when a PI inside the document has no closing '?>'", () => {
    // '<?pi' reaches EOF — the name ends with EOF, no '?>' ever found
    expectError(
      `<root><?pi`,
      `Processing instruction is not closed with "?>".`
    );
  });

  it("should error when a PI after the root has no closing '?>'", () => {
    expectError(
      `<?xml version="1.0"?><root/><?unclosed`,
      `Processing instruction is not closed with "?>".`
    );
  });

  it("should error when a PI has a name but content reaches EOF", () => {
    // Space after name is found, but loop reaches EOF before '?>'
    expectError(
      `<root><?mypi some content without close`,
      `Processing instruction is not closed with "?>".`
    );
  });

  it("should report the correct position of the unclosed PI", () => {
    // PI starts at col 7 (0-based index 6), so col should be 7
    expectErrorAt(
      `<root><?unclosed`,
      `Processing instruction is not closed with "?>".`,
      1, 7
    );
  });

  it("should report correct line for a PI on line 2", () => {
    expectErrorAt(
      `<root>\n<?unclosed`,
      `Processing instruction is not closed with "?>".`,
      2, 1
    );
  });
});


describe("extra text after root via outer loop", () => {

  it("should error when text follows a top-level PI after the root element", () => {
    expectError(
      `<root></root><?pi?>abc`,
      `Extra text at the end`
    );
  });

  it("should report the correct position of the unexpected character", () => {
    expectErrorAt(
      `<root></root><?pi?>X`,
      `Extra text at the end`,
      1, 20
    );
  });

  it("should report correct line and col for multi-line case", () => {
    expectErrorAt(
      `<root></root>\n<?pi?>\nZ`,
      `Extra text at the end`,
      3, 1
    );
  });

  it("should not error for whitespace after a top-level PI", () => {
    // Whitespace is allowed at the top level; only non-whitespace triggers the error
    expect(SyntaxValidator.validate(`<root></root><?pi?>   `)).toBe(true);
  });
});

describe("character data outside the root element", () => {

  it("rejects entity reference after root", () => {
    expectError("<a/>&amp;", "Extra text at the end");
    expectError("<a></a>&#65;", "Extra text at the end");
  });

  it("rejects CDATA outside root", () => {
    expectError("<a/><![CDATA[x]]>", "CDATA section is not allowed outside the root element.");
    expectError("<![CDATA[x]]><a/>", "CDATA section is not allowed outside the root element.");
  });

  it("rejects text after unpaired root", () => {
    expectError("<br>x", "Extra text at the end", { unpairedTags: ["br"] });
  });

  it("rejects a second unpaired root when multipleRoots is false", () => {
    expectError("<br><br>", "Multiple possible root nodes found.", { unpairedTags: ["br"], multipleRoots: false });
  });

  it("still allows comments/PIs after root", () => {
    expectValid("<a/><!--c--><?pi?>");
  });

  it("still allows CDATA and entities inside the root", () => {
    expectValid("<a><![CDATA[x]]>&amp;</a>");
  });
});

describe("content following a skipped subtree", () => {

  it("accepts text after a skipped child inside the root", () => {
    expectValid("<root><script>x < y</script>text</root>", { skipTags: ["..script"] });
  });

  it("accepts entities and comments after a skipped child", () => {
    expectValid("<root><script>x</script>&amp;<!--c--></root>", { skipTags: ["..script"] });
  });

  it("rejects text after a skipped root", () => {
    expectError("<script>x</script>trailing", "Extra text at the end", { skipTags: ["..script"] });
  });
});

describe("closing tag with trailing slash", () => {

  it("rejects a standalone closing tag ending with '/>'", () => {
    expectErrorAt("</a/>", "Closing tag 'a' can't have attributes or invalid starting.", 1, 1);
  });

  it("rejects a closing tag with whitespace or attributes before '/>'", () => {
    expectError("</a />", "Closing tag 'a' can't have attributes or invalid starting.");
    expectError('</a x="1"/>', "Closing tag 'a' can't have attributes or invalid starting.");
  });

  it("rejects a malformed closing tag inside an open element", () => {
    expectErrorAt("<root></child/></root>", "Closing tag 'child' can't have attributes or invalid starting.", 1, 7);
    expectErrorAt("<a></a/>", "Closing tag 'a' can't have attributes or invalid starting.", 1, 4);
  });

  it("rejects an unclosed closing tag ending with '/'", () => {
    expectError("</a/", "Closing tag 'a' doesn't have proper closing.");
  });
});

describe("tags missing closing '>'", () => {

  it("rejects a self-closing tag missing '>'", () => {
    expectErrorAt("<a/", "Unclosed tag 'a'.", 1, 1);
    expectErrorAt('<a x="1"/', "Unclosed tag 'a'.", 1, 1);
    expectErrorAt("<a /", "Unclosed tag 'a'.", 1, 1);
  });

  it("reports the position of an unclosed self-closing child tag", () => {
    expectErrorAt("<root>\n<a/", "Unclosed tag 'a'.", 2, 1);
  });

  it("rejects an unpaired tag missing '>'", () => {
    expectErrorAt("<br", "Unclosed tag 'br'.", 1, 1, { unpairedTags: ["br"] });
    expectErrorAt('<br class="x"', "Unclosed tag 'br'.", 1, 1, { unpairedTags: ["br"] });
  });

  it("rejects a skipped opening tag missing '>' with ValidationError", () => {
    let err;
    try {
      SyntaxValidator.validate("<root><script", { skipTags: ["..script"] });
    } catch (e) {
      err = e;
    }
    expect(err).toBeDefined();
    expect(err.code).toBe("InvalidTag");
    expect(err.message).toBe("Unclosed tag 'script'.");
    expect(err.line).toBe(1);
    expect(err.col).toBe(7);
  });

  it("still accepts properly closed self-closing and unpaired tags", () => {
    expectValid("<a/>");
    expectValid("<br>", { unpairedTags: ["br"] });
    expectValid("<br/>", { unpairedTags: ["br"] });
  });
});
