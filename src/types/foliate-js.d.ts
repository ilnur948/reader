declare module 'foliate-js/book.js' {
  export function makeBook(file: Blob): Promise<any>;
}
declare module 'foliate-js/view.js' {
  const anyExport: any;
  export default anyExport;
}
declare module 'foliate-js/*';