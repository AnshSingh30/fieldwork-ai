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
  return `<label class="file">Import file<input type="file" data-field="${esc(field)}" accept="${esc(accept)}"></label>`
}

export function bindFile(form) {
  const input = form.querySelector('[data-field]')
  input.onchange = async () => {
    const file = input.files[0]
    if (!file) return
    if (file.size > 150000) return alert('Choose a file under 150 KB.')
    const area = form.elements.namedItem(input.dataset.field)
    area.value = await file.text()
    area.dispatchEvent(new Event('input', { bubbles: true }))
  }
}
