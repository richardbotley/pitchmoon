import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { buildPrompt, parseExampleCopy } from "../src/server/example-copy.ts"
import { fieldsFromCopy, solidTitle, stubCopy } from "../src/server/copy.ts"
import { starterChrome } from "../src/server/starter-fields.ts"
import { renderTemplate } from "../src/server/html.ts"
import { templateHtml } from "../src/server/templates.ts"

describe("example copy", () => {
  it("reads landing fields and three pieces from a model reply", () => {
    const parsed = parseExampleCopy(
      'Here you go {"tagline":"Dangerous plants, carefully kept.","summary":"A small plant shop for curious growers.","ctaLabel":"Browse the goods","pieces":[{"title":"Clay cups","body":"A stack of everyday tea cups."},{"title":"Berry glaze","body":"A warm finish for winter bowls."},{"title":"Window shelf","body":"A place for cuttings and pots."}]} thanks',
    )
    assert.ok(parsed)
    assert.equal(parsed?.tagline, "Dangerous plants, carefully kept.")
    assert.equal(parsed?.ctaLabel, "Browse the goods")
    assert.equal(parsed?.pieces[0].title, "Clay cups")
    assert.equal(parsed?.pieces[2].body, "A place for cuttings and pots.")
  })

  it("rejects a thin reply", () => {
    assert.equal(parseExampleCopy('{"pieces":[{"title":"One","body":""}]}'), null)
  })

  it("asks for shop items in the prompt", () => {
    const prompt = buildPrompt({
      businessIdea: "A small plant shop with blue flowers",
      templateId: "shop",
      answers: ["Ferns in blue pots"],
    })
    assert.match(prompt, /shop items/)
    assert.match(prompt, /Ferns in blue pots/)
    assert.match(prompt, /ctaLabel/)
    assert.match(prompt, /contactHeading/)
    assert.match(prompt, /footerNote/)
    assert.doesNotMatch(prompt, /\u2014/)
  })

  it("puts example pieces into a shop preview", () => {
    const copy = stubCopy({
      recipientName: "Leila",
      businessIdea: "A small plant shop with blue flowers",
      note: "For the window.",
      templateId: "shop",
    })
    copy.highlight1 = "Clay cups"
    copy.highlight2 = "Berry glaze"
    copy.highlight3 = "Window shelf"
    copy.body1 = "A stack of everyday tea cups."
    copy.body2 = "A warm finish for winter bowls."
    copy.body3 = "A place for cuttings and pots."
    copy.ctaLabel = "Browse the goods"
    const fields = fieldsFromCopy(copy)
    const chrome = starterChrome(fields, "shop", copy.businessName)
    const html = renderTemplate(templateHtml("shop"), { ...fields, ...chrome })
    assert.match(html, /Clay cups/)
    assert.match(html, /A stack of everyday tea cups\./)
    assert.match(html, /Browse the goods/)
    assert.match(html, /id="contact"/)
    assert.match(html, /Products/)
    assert.match(html, /footer-note/)
    assert.doesNotMatch(html, /You can ask for this at/)
    assert.doesNotMatch(html, /A note with the gift/)
  })

  it("keeps stub titles when example titles are too thin", () => {
    assert.equal(solidTitle("tips", "On starting before you are ready"), "On starting before you are ready")
    assert.equal(solidTitle("nerds", "What to keep"), "What to keep")
    assert.equal(solidTitle("Clay cups for tea", "Fallback"), "Clay cups for tea")
  })

  it("keeps the fallback sentence when bodies are missing", () => {
    const copy = stubCopy({
      recipientName: "Leila",
      businessIdea: "A small plant shop",
      note: "For the window.",
      templateId: "shop",
    })
    const fields = fieldsFromCopy(copy)
    const chrome = starterChrome(fields, "shop", copy.businessName)
    assert.match(chrome.body1, /You can ask for this at/)
    assert.equal(chrome.ctaLabel, "Browse the goods")
  })
})
