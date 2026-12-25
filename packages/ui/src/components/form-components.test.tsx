// @vitest-environment jsdom
import { ICON_NAMES } from '@laffa/shared'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Camera } from 'lucide-react'
import { type ComponentProps, useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { BannerSlide } from './banner-slide'
import { BrandIcon } from './brand-icon'
import { ChoiceRow } from './choice-row'
import { ColorPicker } from './color-picker'
import { ConfirmSheet } from './confirm-sheet'
import { Field } from './field'
import { IconPicker } from './icon-picker'
import { SelectField } from './select-field'
import { Switch } from './switch'
import { UploadField } from './upload-field'
import { ZoomPhoto } from './zoom-photo'

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})
afterEach(cleanup)

const button = (name: string) => screen.getByRole('button', { name })

describe('SelectField', () => {
  const options = [
    { value: 1, label: 'القوصية' },
    { value: 2, label: 'منفلوط', extra: 'قريبًا' },
    { value: 3, label: 'ديروط' },
  ]
  function Centers({ start = null, onChange }: { start?: number | null; onChange?: (value: number) => void }) {
    const [value, setValue] = useState(start)
    return (
      <Field label="المركز" error="اختار المركز من القايمة.">
        <SelectField
          value={value}
          onChange={(next) => {
            setValue(next)
            onChange?.(next)
          }}
          options={options}
          placeholder="اختار المركز"
          title="المركز"
          closeLabel="اقفل"
        />
      </Field>
    )
  }

  it('says its label, its value and its error', () => {
    const { rerender } = render(<Centers />)
    expect(button('المركز').getAttribute('aria-invalid')).toBe('true')
    const description = () =>
      (button('المركز').getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent)
    expect(description()).toEqual(['اختار المركز', 'اختار المركز من القايمة.'])
    rerender(<Centers key="chosen" start={3} />)
    expect(description()[0]).toBe('ديروط')
  })

  it('takes one press on a row, closes, and gives the focus back', async () => {
    const onChange = vi.fn()
    render(<Centers onChange={onChange} />)
    await userEvent.click(button('المركز'))
    await userEvent.click(screen.getByText('منفلوط'))
    expect(onChange).toHaveBeenCalledWith(2)
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement === button('المركز')).toBe(true))
  })

  it('works from the keyboard: arrows move without closing, and space takes the row', async () => {
    const onChange = vi.fn()
    render(<Centers start={1} onChange={onChange} />)
    button('المركز').focus()
    await userEvent.keyboard('{Enter}')
    screen.getByRole('radio', { name: 'القوصية' }).focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('dialog', { name: 'المركز' })).toBeTruthy()
    await userEvent.keyboard(' ')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onChange).toHaveBeenLastCalledWith(2)
  })

  it('closes with escape and changes nothing', async () => {
    const onChange = vi.fn()
    render(<Centers start={1} onChange={onChange} />)
    await userEvent.click(button('المركز'))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('UploadField', () => {
  const texts = {
    running: 'بنرفع الصورة', done: 'اترفعت', failed: 'الرفع وقف', cancel: 'وقّف رفع وش البطاقة', remove: 'شيل وش البطاقة',
  }
  const handlers = { onPick: vi.fn(), onRetry: vi.fn(), onRemove: vi.fn() }
  const show = (props: Partial<ComponentProps<typeof UploadField>> = {}) =>
    render(
      <UploadField label="وش البطاقة" hint="صوّرها" icon={Camera} state={{ status: 'empty' }} texts={texts} {...handlers} {...props} />,
    )
  const input = () => screen.getByLabelText<HTMLInputElement>(/وش البطاقة/)
  const photo = new File(['x'], 'card.jpg', { type: 'image/jpeg' })

  it('takes a photo, and the same photo again later', async () => {
    show()
    expect(input().accept).toBe('image/*')
    await userEvent.upload(input(), photo)
    expect(input().value).toBe('')
    await userEvent.upload(input(), photo)
    expect(handlers.onPick.mock.calls).toEqual([[photo], [photo]])
  })

  it('shows what is happening, and lets the person stop it', async () => {
    show({ state: { status: 'running' } })
    expect(screen.getByRole('status').textContent).toContain('بنرفع الصورة')
    await userEvent.click(button('وقّف رفع وش البطاقة'))
    expect(handlers.onRemove).toHaveBeenCalledOnce()
  })

  it('shows the photo once it is there', () => {
    show({ state: { status: 'done', previewUrl: 'blob:photo' } })
    expect(document.querySelector('img')?.src).toBe('blob:photo')
    expect(screen.getByText('اترفعت')).toBeTruthy()
    expect(button('شيل وش البطاقة')).toBeTruthy()
    expect(screen.queryByLabelText(/صوّرها/)).toBeNull()
  })

  it('sends the same photo again after a lost connection, and asks for another if the photo is wrong', async () => {
    const { rerender } = show({ state: { status: 'failed', canRetry: true } })
    await userEvent.click(button('وش البطاقة الرفع وقف'))
    expect(handlers.onRetry).toHaveBeenCalledOnce()
    rerender(
      <UploadField label="وش البطاقة" hint="صوّرها" icon={Camera} state={{ status: 'failed', error: 'الصورة كبيرة' }} texts={texts} {...handlers} />,
    )
    expect(screen.getByText('الصورة كبيرة')).toBeTruthy()
    expect(input().type).toBe('file')
  })

  it('says that it is missing', () => {
    show({ error: 'ارفع الصور المطلوبة.' })
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('ارفع الصور المطلوبة.')).toBeTruthy()
  })
})

describe('Switch', () => {
  it('changes once, and not again while the change is being saved', async () => {
    const onCheckedChange = vi.fn()
    const { rerender } = render(<Switch label="الحمراء مفتوحة" checked={false} onCheckedChange={onCheckedChange} />)
    await userEvent.click(screen.getByRole('switch', { name: 'الحمراء مفتوحة' }))
    expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith(true)
    rerender(<Switch label="الحمراء مفتوحة" checked onCheckedChange={onCheckedChange} pending />)
    await userEvent.click(screen.getByRole('switch'))
    expect(onCheckedChange).toHaveBeenCalledOnce()
    expect(screen.getByRole('switch').getAttribute('aria-busy')).toBe('true')
  })
})

it.each(['chips', 'segmented'] as const)('ChoiceRow (%s) has one choice, which a second press keeps', async (look) => {
  const onChange = vi.fn()
  render(
    <ChoiceRow look={look} label="الحالة" value="a" onChange={onChange} options={[{ value: 'a', label: 'أ' }, { value: 'b', label: 'ب' }]} />,
  )
  expect(screen.getByRole('radiogroup', { name: 'الحالة' })).toBeTruthy()
  await userEvent.click(screen.getByRole('radio', { name: 'أ' }))
  expect(onChange).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('radio', { name: 'ب' }))
  expect(onChange).toHaveBeenCalledExactlyOnceWith('b')
})

describe('ConfirmSheet', () => {
  const props = { open: true, title: 'توقف الحساب؟', confirmLabel: 'وقّف', cancelLabel: 'رجوع', onOpenChange: vi.fn(), onConfirm: vi.fn() }

  it('stays open while it works, whatever is pressed', async () => {
    render(<ConfirmSheet {...props} pending />)
    await userEvent.click(button('رجوع'))
    await userEvent.keyboard('{Escape}')
    await userEvent.click(button('وقّف'))
    expect(props.onOpenChange).not.toHaveBeenCalled()
    expect(props.onConfirm).not.toHaveBeenCalled()
  })

  it('confirms or goes back, and shows an error', async () => {
    render(<ConfirmSheet {...props} error="جرّب تاني" />)
    expect(screen.getByRole('alert').textContent).toBe('جرّب تاني')
    await userEvent.click(button('وقّف'))
    expect(props.onConfirm).toHaveBeenCalledOnce()
    await userEvent.click(button('رجوع'))
    expect(props.onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
  })
})

describe('icons and colors', () => {
  it('has a drawing for every name, and a store for one it does not know', () => {
    render(ICON_NAMES.map((name) => <BrandIcon key={name} name={name} data-testid="icon" />))
    const drawings = screen.getAllByTestId('icon').map((icon) => icon.innerHTML)
    expect(new Set(drawings).size).toBe(ICON_NAMES.length)
    cleanup()
    render(<BrandIcon name="nothing" data-testid="icon" />)
    expect(screen.getByTestId('icon').innerHTML).toBe(drawings[ICON_NAMES.indexOf('store')])
  })

  it('picks an icon and a color by name', async () => {
    const [onIcon, onColor] = [vi.fn(), vi.fn()]
    render(
      <>
        <IconPicker label="الأيقونة" value="pill" onChange={onIcon} />
        <ColorPicker label="اللون" value="teal" onChange={onColor} colors={[{ value: 'teal', label: 'تركواز' }, { value: 'yellow', label: 'أصفر' }]} />
      </>,
    )
    expect(screen.getByRole('radio', { name: 'pill' }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(screen.getByRole('radio', { name: 'fish' }))
    await userEvent.click(screen.getByRole('radio', { name: 'أصفر' }))
    expect(onIcon).toHaveBeenCalledExactlyOnceWith('fish')
    expect(onColor).toHaveBeenCalledExactlyOnceWith('yellow')
  })
})

describe('BannerSlide', () => {
  const texts = { title: 'مشويات', subtitle: 'سخنة', badge: 'جديد', button: 'اطلب' }

  it.each([['yellow', 'navy'], ['orange', 'navy'], ['purple', 'white'], ['teal', 'white'], ['navy', 'white']] as const)(
    'on %s writes in %s', (color, ink) => {
      const { container } = render(<BannerSlide {...texts} color={color} icon="soup" />)
      expect(container.firstElementChild?.className).toContain(ink === 'white' ? 'text-white' : 'text-navy-800')
    },
  )

  it('shows a photo in the place of the icon, and leaves out empty lines', () => {
    const { container } = render(<BannerSlide title="مشويات" color="teal" icon={null} imageUrl="https://cdn/1.webp" />)
    expect(container.querySelector('img')?.src).toBe('https://cdn/1.webp')
    expect(container.textContent).toBe('مشويات')
  })
})

describe('ZoomPhoto', () => {
  it('opens the photo large, and gives the focus back', async () => {
    const onError = vi.fn()
    render(<ZoomPhoto label="وش البطاقة" src="https://cdn/1.webp" openLabel="كبّر وش البطاقة" closeLabel="اقفل" onError={onError} />)
    const opener = button('كبّر وش البطاقة')
    await userEvent.click(opener)
    expect(screen.getByRole('dialog', { name: 'وش البطاقة' })).toBeTruthy()
    expect(screen.getByRole<HTMLImageElement>('img', { name: 'وش البطاقة' }).src).toBe('https://cdn/1.webp')
    await userEvent.click(button('اقفل'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(opener))
    fireEvent.error(opener.querySelector('img')!)
    expect(onError).toHaveBeenCalledOnce()
  })
})

it('IconPicker opens at the icon that is chosen', () => {
  const offset = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(224)
  render(<IconPicker label="الأيقونة" value="pill" onChange={() => {}} />)
  offset.mockRestore()
  expect(screen.getByRole('radiogroup').scrollTop).toBeGreaterThan(150)
})
