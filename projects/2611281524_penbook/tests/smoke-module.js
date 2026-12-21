export const smokeModule = {
  testOnly: true,
  label: "Contract test",
  sourceLabel: "Test payload",
  create: () => ({ text: "Module works", tone: "green" }),
  properties: [{ key: "tone", label: "Tone", options: ["green", "purple"] }],
  validate(data) {
    if (typeof data.text !== "string" || !["green", "purple"].includes(data.tone)) throw new Error("Invalid test payload.");
  },
  readSource: data => data.text,
  writeSource: (data, text) => { data.text = text; },
  present(data) {
    const element = document.createElement("output");
    element.style.color = data.tone;
    element.textContent = data.text;
    return element;
  },
};
