// Unambiguous date/time: "1 Dec 2026, 09:37 GMT+5:30" (viewer's timezone) (month as a word, timezone shown, so 01/12 cannot be misread).
export const fmtDateTime = (iso: string | null): string =>
  iso
    ? new Date(iso).toLocaleString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
      })
    : '—';
