export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  )

export function fileInput(field, accept) {
  return `<label class="file">Import file<input type="file" data-field="${esc(field)}" accept="${esc(accept)}"></label><span class="hint" role="status" data-import></span>`
}

export function bindFile(form) {
  const input = form.querySelector('[data-field]')
  input.onchange = async () => {
    const file = input.files[0]
    if (!file) return
    const area = form.elements.namedItem(input.dataset.field)
    const note = form.querySelector('[data-import]')
    const original = area.value
    note.textContent = 'Reading file…'
    input.disabled = true
    area.setCustomValidity('Wait for the file to load.')
    try {
      if (file.size > 450000) throw Error('Choose a file under 450 KB.')
      const text = await file.text()
      if (!text.trim() || /[\u0000\uFFFD]/.test(text)) throw Error('Use nonempty UTF-8 text.')
      if (text.length > (input.dataset.field === 'series' ? 120000 : 150000))
        throw Error('File exceeds the character limit.')
      if (area.value !== original) throw Error('Input changed. Choose the file again to replace it.')
      area.value = text
      area.dispatchEvent(new Event('input', { bubbles: true }))
      note.textContent = 'Loaded ' + file.name
    } catch (err) {
      note.textContent = err.message
    } finally {
      area.setCustomValidity('')
      input.disabled = false
      input.value = ''
    }
  }
}

export function saveJson(name, data) {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
