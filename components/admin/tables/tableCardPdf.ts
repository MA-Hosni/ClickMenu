import QRCode from "qrcode"

// A single A4 image. Canvas shapes mixed scripts with the browser's fonts.
// Lossless RGB keeps the QR grid sharp without embedding fonts or sending the URL.
export async function tableCardPdf(
  url: string, restaurant: string, table: string, invitation: string, help: string, rtl: boolean,
) {
  const canvas = document.createElement("canvas")
  canvas.width = 1488
  canvas.height = 2105
  const ctx = canvas.getContext("2d")
  if (!ctx) throw Error("Canvas unavailable")
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.direction = rtl ? "rtl" : "ltr"
  const ink = "#252b20"
  const olive = "#53623a"
  function line(text: string, y: number, size: number, color = ink, weight = 600) {
    ctx!.fillStyle = color
    ctx!.font = weight + " " + size + "px Arial, sans-serif"
    ctx!.fillText(text, 744, y, 1280)
  }
  function heading(text: string, y: number, size: number) {
    // Fit even unbroken labels, splitting only between grapheme clusters.
    const clusters = Array.from(new Intl.Segmenter().segment(text), part => part.segment)
    const breaks = clusters.flatMap((ch, i) => /\s/.test(ch) ? [i] : [])
    const middle = clusters.length / 2
    const split = breaks.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? Math.ceil(middle)
    const pair = [clusters.slice(0, split).join("").trim(), clusters.slice(split).join("").trim()]
    for (; size >= 16; size -= 2) {
      ctx!.font = "700 " + size + "px Arial, sans-serif"
      const rows = ctx!.measureText(text).width <= 1250 ? [text] : pair
      if (rows.some(row => ctx!.measureText(row).width > 1250)) continue
      rows.forEach((row, i) => line(row, y + (i - (rows.length - 1) / 2) * size * 1.22, size, ink, 700))
      return
    }
    line(text, y, 30)
  }
  heading(restaurant, 185, 78)
  ctx.fillStyle = olive
  ctx.fillRect(658, 335, 172, 7)
  heading(table, 514, 112)
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "H" })
  const unit = Math.floor(1030 / (modules.size + 8))
  const offset = Math.floor(modules.size * unit / 2)
  ctx.fillStyle = "#000000"
  for (let y = 0; y < modules.size; y++)
    for (let x = 0; x < modules.size; x++)
      if (modules.get(y, x)) ctx.fillRect(744 - offset + x * unit, 1170 - offset + y * unit, unit, unit)
  line(invitation, 1750, 72, olive, 700)
  line(help, 1850, 45, ink, 400)
  line("ClickMenu", 2010, 36, olive)
  return singlePage(ctx.getImageData(0, 0, canvas.width, canvas.height))
}

async function singlePage({ width, height, data }: ImageData) {
  const rgb = new Uint8Array(width * height * 3)
  for (let i = 0, j = 0; i < data.length; i += 4) {
    rgb[j++] = data[i]
    rgb[j++] = data[i + 1]
    rgb[j++] = data[i + 2]
  }
  const compressed = new Blob([rgb]).stream().pipeThrough(new CompressionStream("deflate"))
  const image = await new Response(compressed).blob()
  const paint = "q 595 0 0 842 0 0 cm /Card Do Q"
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Card 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + paint.length + " >>\nstream\n" + paint + "\nendstream",
    new Blob([
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${image.size} >>\nstream\n`,
      image, "\nendstream",
    ]),
  ]
  const parts = [new Blob(["%PDF-1.4\n"])]
  let offset = parts[0].size
  let index = "xref\n0 6\n0000000000 65535 f \n"
  objects.forEach((body, i) => {
    index += String(offset).padStart(10, "0") + " 00000 n \n"
    const part = new Blob([i + 1 + " 0 obj\n", body, "\nendobj\n"])
    parts.push(part)
    offset += part.size
  })
  return new Blob([...parts, index, "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + offset + "\n%%EOF\n"],
    { type: "application/pdf" })
}
