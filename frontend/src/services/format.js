export function size(bytes) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KiB'
  return (bytes / 1048576).toFixed(2) + ' MiB'
}

export function date(value) {
  return value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Never recorded'
}

const extensions = {
  PDF: ['pdf'], Image: ['jpg','jpeg','png','webp','gif','svg','bmp'],
  Document: ['doc','docx','txt','md','odt','rtf'],
  Spreadsheet: ['csv','xlsx','xls','ods'], Presentation: ['ppt','pptx','odp'],
}
export const types = [...Object.keys(extensions), 'Other']
export function fileType(name) {
  const ext = name.includes('.') && name.split('.').pop().toLowerCase()
  return types.find(type => extensions[type]?.includes(ext)) || 'Other'
}
