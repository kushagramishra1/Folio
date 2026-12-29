// Only text leaves the browser when the host has no malware scanner.
async function recognize(input: File | HTMLCanvasElement) {
  const { createWorker } = await import("tesseract.js");
  const base = location.origin + "/readers/";
  const worker = await createWorker("eng", 1, {
    workerPath: base + "worker.min.js",
    corePath: base + "tesseract-core-lstm.wasm.js",
    langPath: base,
    workerBlobURL: false,
    errorHandler: () => {},
  });
  try {
    return (await worker.recognize(input)).data.text;
  } finally {
    await worker.terminate();
  }
}

async function pdf(file: File) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/readers/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    maxImageSize: 16000000,
    useWasm: false,
  });
  try {
    const documentPdf = await task.promise;
    if (documentPdf.numPages > 30) throw Error();
    const pages: string[] = [];
    for (let index = 1; index <= documentPdf.numPages; index++) {
      const page = await documentPdf.getPage(index);
      const content = await page.getTextContent();
      let text = content.items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
        )
        .join("");
      if (text.trim().length < 30) {
        const viewport = page.getViewport({ scale: 2 });
        if (viewport.width * viewport.height > 12000000) throw Error();
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        text = (await recognize(canvas)).trim() || text;
      }
      pages.push(text);
      page.cleanup();
    }
    return pages.join("\n");
  } finally {
    await task.destroy();
  }
}

async function docx(file: File) {
  const { unzipSync } = await import("fflate");
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) =>
      entry.name === "word/document.xml" && entry.originalSize <= 8000000,
  });
  const content = files["word/document.xml"];
  if (!content || content.length > 8000000) throw Error();
  const xml = new TextDecoder().decode(content);
  if (xml.includes("<!DOCTYPE")) throw Error();
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw Error();
  return Array.from(doc.getElementsByTagNameNS("*", "p"), (paragraph) =>
    Array.from(paragraph.getElementsByTagNameNS("*", "*"), (node) => {
      // Word can store many lines inside one paragraph, split across runs.
      switch (node.localName) {
        case "t":
          return node.textContent ?? "";
        case "br":
        case "cr":
          return "\n";
        case "tab":
          return "\t";
        default:
          return "";
      }
    }).join(""),
  ).join("\n");
}

export async function textFile(file: File) {
  if (!file.size || file.size > 8388608)
    throw Error("Choose a nonempty file up to 8 MB.");
  if (/\.txt$/i.test(file.name)) return file;
  try {
    let text = "";
    if (/\.pdf$/i.test(file.name)) text = await pdf(file);
    else if (/\.docx$/i.test(file.name)) text = await docx(file);
    else if (/\.(jpe?g|png)$/i.test(file.name)) {
      const bitmap = await createImageBitmap(file);
      const pixels = bitmap.width * bitmap.height;
      bitmap.close();
      if (pixels > 16000000) throw Error();
      text = await recognize(file);
    }
    if (!text.trim() || text.length > 100000) throw Error();
    return new File([text.trim()], file.name.replace(/\.[^.]+$/, ".txt"), {
      type: "text/plain",
    });
  } catch {
    throw Error(
      "Cannot read this file. Try a smaller unlocked document or paste the resume text.",
    );
  }
}
