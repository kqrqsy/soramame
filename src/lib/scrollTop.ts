/** いまの画面を一番上までスクロールする（画面は .app-main の枠の中でスクロールする。DESIGN.md §11.3） */
export function scrollScreenToTop(): void {
  document.querySelector('.app-main')?.scrollTo(0, 0);
}
