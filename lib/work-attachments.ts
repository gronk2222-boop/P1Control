export function validateWorkAttachments(files: readonly File[]) {
 for (const file of files) {
  if (file.size === 0) throw new Error(`«${file.name}» — пустой файл. Выберите другой файл.`);
  if (file.size > 10 * 1024 * 1024) throw new Error(`«${file.name}» больше 10 МБ. Выберите файл меньшего размера.`);
 }
}
