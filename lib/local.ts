/** 전에 이 브라우저에 두던 폴더 이름(D44)과 API 키를 지운다. 이제 키는 서버에만 있다 (D47). */
export function forgetOldItems() {
  for (const name of Object.keys(localStorage)) {
    if (name === 'pyohyeon-note.folder-name' || name.startsWith('pyohyeon-note.api-key')) localStorage.removeItem(name)
  }
}
