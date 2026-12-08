const query = new URLSearchParams(window.location.search)

for (const side of ["original", "port"]) {
  const frame = document.getElementById(side)
  if (frame instanceof HTMLIFrameElement) {
    const forwarded = new URLSearchParams(query)
    forwarded.set("side", side)
    frame.src = `./side.html?${forwarded.toString()}`
  }
}

export {}
