const LEAD_IN =
  /^(?:(?:sure|certainly|okay|ok)\b[^\n]*[!.:]|(?:here(?:'s| is| are)|below is|this is)\b[^\n]*:)$/i;

/**
 * Turns a model answer into file content: drops a one line introduction, a
 * wrapping markdown fence and anything said after that fence.
 */
export function cleanCode(answer: string, path = ""): string {
  const isMarkdown = /\.md$/i.test(path);
  let lines = answer.replace(/\r\n/g, "\n").trim().split("\n");

  if (lines.length > 1 && LEAD_IN.test(lines[0].trim())) {
    lines = lines.slice(1);
    while (lines.length > 0 && lines[0].trim() === "") {
      lines.shift();
    }
  }

  const opening = lines[0]?.trim().match(/^```\s*([\w+-]*)$/);
  // A Markdown file may legitimately start with a code block of its own.
  if (opening && (!isMarkdown || ["", "md", "markdown"].includes(opening[1].toLowerCase()))) {
    const body = lines.slice(1);
    const isFence = (line: string) => line.trimEnd() === "```";
    // Markdown can contain nested fences, so the wrapper closes at the last one.
    let closing = -1;
    if (isMarkdown) {
      body.forEach((line, index) => {
        if (isFence(line)) closing = index;
      });
    } else {
      closing = body.findIndex(isFence);
    }
    lines = closing === -1 ? body : body.slice(0, closing);
  } else if (!isMarkdown && lines.at(-1)?.trim() === "```") {
    lines = lines.slice(0, -1);
  }

  const code = lines.join("\n").trim();
  if (!code) {
    throw new Error("The model returned no code.");
  }
  return `${code}\n`;
}
