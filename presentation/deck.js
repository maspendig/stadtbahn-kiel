(() => {
  const stage = document.getElementById('stage')
  const slides = Array.from(document.querySelectorAll('.slide'))
  const counter = document.getElementById('counter')
  let index = 0

  const pad = (value) => String(value).padStart(2, '0')

  for (const [position, slide] of slides.entries()) {
    const page = slide.querySelector('.page')
    if (page) page.textContent = pad(position + 1)
  }

  function show (nextIndex) {
    index = Math.max(0, Math.min(slides.length - 1, nextIndex))
    for (const [position, slide] of slides.entries()) {
      slide.classList.toggle('active', position === index)
    }
    counter.textContent = `${pad(index + 1)} / ${pad(slides.length)}`
    history.replaceState(null, '', `#slide-${index + 1}`)
  }

  function resize () {
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720)
    stage.style.transform = `scale(${scale})`
  }

  function fromHash () {
    const match = window.location.hash.match(/#slide-(\d+)/)
    return match ? Number(match[1]) - 1 : 0
  }

  window.addEventListener('resize', resize)
  window.addEventListener('hashchange', () => show(fromHash()))

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented) return

    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(event.key)) {
      event.preventDefault()
      show(index + 1)
      return
    }

    if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) {
      event.preventDefault()
      show(index - 1)
      return
    }

    if (event.key === 'Home') {
      event.preventDefault()
      show(0)
      return
    }

    if (event.key === 'End') {
      event.preventDefault()
      show(slides.length - 1)
      return
    }

    if (event.key.toLowerCase() === 'f') {
      event.preventDefault()
      if (document.fullscreenElement) {
        document.exitFullscreen()
      } else {
        document.documentElement.requestFullscreen()
      }
      return
    }

    if (event.key.toLowerCase() === 'p') {
      event.preventDefault()
      window.print()
    }
  })

  resize()
  show(fromHash())
})()
