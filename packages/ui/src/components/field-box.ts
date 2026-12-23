// The look shared by every text field. The focus ring is the design's 3px navy-100 shadow.
export const fieldBox = 'h-12 w-full rounded-xl border-[1.5px] border-input bg-card shadow-xs'

/** For a box that wraps the real input (phone, password). */
export const fieldGroup = `${fieldBox} flex overflow-hidden focus-within:border-ring focus-within:ring-3 focus-within:ring-navy-100 has-[input:disabled]:bg-transparent`

export const fieldText =
  'text-body leading-6 text-foreground outline-none placeholder:text-placeholder disabled:text-sand-500'
