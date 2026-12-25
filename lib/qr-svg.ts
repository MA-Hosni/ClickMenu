import QRCode from "qrcode"

export function qrSvg(url: string) {
  return QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 4,
    width: 320,
    color: { dark: "#252b20", light: "#ffffff" },
  })
}

export function downloadQrSvg(svg: string, filename: string) {
  const objectUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }))
  try {
    const link = document.createElement("a")
    link.href = objectUrl
    link.download = filename
    link.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }
}
