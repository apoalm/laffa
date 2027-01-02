// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Search } from 'lucide-react'
import { type ComponentProps, createRef, type ReactNode, useState } from 'react'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'

import { Badge } from './badge'
import { Button } from './button'
import { DirectionProvider } from './direction'
import { EmptyState } from './empty-state'
import { Field } from './field'
import { Input } from './input'
import { LanguageToggle } from './language-toggle'
import { OtpInput } from './otp-input'
import { PageHeader } from './page-header'
import { PasswordInput } from './password-input'
import { PhoneInput } from './phone-input'
import { Popover } from './popover'
import { RadioGroup, RadioGroupItem } from './radio-group'
import { toast, Toaster } from './toaster'

beforeAll(() => {
  // jsdom has neither; input-otp and Radix call them.
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  document.elementFromPoint = () => null
})
afterEach(cleanup)

const rtl = (node: ReactNode) => render(<DirectionProvider dir="rtl">{node}</DirectionProvider>)
const directionOf = (element: Element) => element.closest('[dir]')?.getAttribute('dir')

function Otp(props: Partial<ComponentProps<typeof OtpInput>>) {
  const [value, setValue] = useState('')
  return (
    <OtpInput
      aria-label="Code"
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next)
        props.onChange?.(next)
      }}
    />
  )
}

describe('Button', () => {
  test('cannot be pressed and says it is busy while loading', async () => {
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        Send
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Send' })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.getAttribute('aria-busy')).toBe('true')
    await userEvent.click(button)
    await userEvent.click(button)
    await userEvent.keyboard('{Enter} ')
    expect(onClick).not.toHaveBeenCalled()
  })

  test('keeps keyboard focus when it starts loading', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button onClick={onClick}>Send</Button>)
    await userEvent.tab()
    rerender(
      <Button loading onClick={onClick}>
        Send
      </Button>,
    )
    const button = screen.getByRole('button')
    expect(document.activeElement).toBe(button)
    expect(button.hasAttribute('disabled')).toBe(false)
    await userEvent.keyboard('{Enter}')
    expect(onClick).not.toHaveBeenCalled()
  })

  test('does not submit its form while loading', async () => {
    const onSubmit = vi.fn((event: { preventDefault(): void }) => event.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <input aria-label="Name" />
        <Button type="submit" loading>
          Send
        </Button>
      </form>,
    )
    await userEvent.click(screen.getByRole('button'))
    await userEvent.type(screen.getByRole('textbox'), 'a{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test('is natively disabled when disabled', () => {
    render(<Button disabled>Send</Button>)
    expect(screen.getByRole<HTMLButtonElement>('button').disabled).toBe(true)
  })

  test('makes a disabled link inert', async () => {
    const onClick = vi.fn()
    const onParent = vi.fn()
    render(
      <div onClick={onParent}>
        <Button asChild disabled>
          <a href="#next" onClick={onClick}>
            Next
          </a>
        </Button>
      </div>,
    )
    const link = screen.getByRole('link', { name: 'Next' })
    expect(link.getAttribute('aria-disabled')).toBe('true')
    expect(link.hasAttribute('aria-busy')).toBe(false)
    expect(link.className).toContain('aria-disabled:bg-sand-300')
    expect(fireEvent.click(link)).toBe(false)
    link.focus()
    await userEvent.keyboard('{Enter}')
    expect(onClick).not.toHaveBeenCalled()
    expect(onParent).not.toHaveBeenCalled()
  })

  test('leaves an enabled link working', () => {
    const onClick = vi.fn()
    render(
      <Button asChild>
        <a href="#next" onClick={onClick}>
          Next
        </a>
      </Button>,
    )
    const link = screen.getByRole('link')
    expect(link.hasAttribute('aria-disabled')).toBe(false)
    fireEvent.click(link)
    expect(onClick).toHaveBeenCalledOnce()
  })

  test('is pressable and not busy by default', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Send</Button>)
    const button = screen.getByRole('button')
    expect(button.hasAttribute('aria-busy')).toBe(false)
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })

  test('keeps a loading link from being followed', () => {
    const onClick = vi.fn()
    render(
      <Button asChild loading>
        <a href="#next" onClick={onClick}>
          Next
        </a>
      </Button>,
    )
    const link = screen.getByRole('link', { name: 'Next' })
    expect(link.getAttribute('aria-disabled')).toBe('true')
    expect(fireEvent.click(link)).toBe(false)
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('Field', () => {
  test('names its input and describes it with the hint', () => {
    render(
      <Field label="Name" hint="As on your ID" optionalLabel="Optional">
        <Input />
      </Field>,
    )
    const input = screen.getByRole('textbox', { name: /Name/ })
    expect(input.getAttribute('dir')).toBe('auto')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
    const described = input.getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(described)?.textContent).toBe('As on your ID')
    expect(screen.getByText('Optional')).toBeDefined()
  })

  test('replaces the hint with an announced error on an invalid input', () => {
    render(
      <Field label="Name" hint="As on your ID" error="Write your name">
        <Input />
      </Field>,
    )
    const input = screen.getByRole('textbox')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('Write your name')
    expect(input.getAttribute('aria-describedby')).toBe(alert.id)
    expect(screen.queryByText('As on your ID')).toBeNull()
  })

  test('keeps the id and description its child brings', () => {
    render(
      <>
        <p id="extra">Extra</p>
        <Field label="Name" hint="As on your ID">
          <Input id="own-id" aria-describedby="extra" />
        </Field>
      </>,
    )
    const input = screen.getByRole('textbox', { name: 'Name' })
    expect(input.id).toBe('own-id')
    const described = input.getAttribute('aria-describedby')!.split(' ')
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual(['Extra', 'As on your ID'])
  })

  test('can hide its label from sight but not from screen readers', () => {
    render(
      <Field label="Code" hideLabel>
        <Input />
      </Field>,
    )
    expect(screen.getByRole('textbox', { name: 'Code' })).toBeDefined()
    expect(screen.getByText('Code').closest('.sr-only')).not.toBeNull()
  })

  test.each([
    ['PhoneInput', <PhoneInput key="phone" invalid={false} />],
    ['PasswordInput', <PasswordInput key="password" invalid={false} showLabel="Show" hideLabel="Hide" />],
    ['OtpInput', <Otp key="otp" invalid={false} aria-label="Phone number" />],
  ])('lets an explicit invalid={false} win over the error on %s', (_name, child) => {
    render(
      <Field label="Phone number" error="Wrong">
        {child}
      </Field>,
    )
    expect(screen.getByLabelText('Phone number').hasAttribute('aria-invalid')).toBe(false)
  })

  test.each([
    ['PhoneInput', <PhoneInput key="phone" />],
    ['PasswordInput', <PasswordInput key="password" showLabel="Show" hideLabel="Hide" />],
    ['OtpInput', <Otp key="otp" aria-label="Phone number" />],
  ])('wires the error to the input inside %s', (_name, child) => {
    render(
      <Field label="Phone number" error="Wrong">
        {child}
      </Field>,
    )
    const input = screen.getByLabelText('Phone number')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
  })
})

describe('left to right fields in an Arabic page', () => {
  test('PhoneInput keeps +20 before the number', () => {
    rtl(<PhoneInput aria-label="Mobile" />)
    const input = screen.getByRole('textbox', { name: 'Mobile' })
    expect(directionOf(input)).toBe('ltr')
    expect(input.getAttribute('type')).toBe('tel')
    const prefix = screen.getByText('+20')
    expect(prefix.closest('[dir]')).toBe(input.closest('[dir]'))
    expect(prefix.compareDocumentPosition(input)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  test('PasswordInput', () => {
    rtl(<PasswordInput aria-label="Password" showLabel="Show" hideLabel="Hide" />)
    expect(directionOf(screen.getByLabelText('Password'))).toBe('ltr')
  })

  test('OtpInput', () => {
    rtl(<Otp />)
    expect(directionOf(screen.getByRole('textbox', { name: 'Code' }))).toBe('ltr')
  })
})

describe('invalid and focus styles', () => {
  test.each([true, 'true'] as const)('PhoneInput and PasswordInput take aria-invalid=%s', (value) => {
    render(
      <>
        <PhoneInput aria-label="Mobile" aria-invalid={value} />
        <PasswordInput aria-label="Password" aria-invalid={value} showLabel="Show" hideLabel="Hide" />
      </>,
    )
    for (const name of ['Mobile', 'Password']) {
      const input = screen.getByLabelText(name, { selector: 'input' })
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(input.parentElement!.className).toContain('border-danger')
    }
  })

  // Forced-colors mode drops shadows and border colors, but paints a transparent outline.
  test.each([
    ['Input', <Input key="input" aria-label="Field" />, (input: Element) => input],
    ['PhoneInput', <PhoneInput key="phone" aria-label="Field" />, (input: Element) => input.parentElement!],
    [
      'PasswordInput',
      <PasswordInput key="password" aria-label="Field" showLabel="Show" hideLabel="Hide" />,
      (input: Element) => input.parentElement!,
    ],
  ])('%s keeps a focus outline for forced colors', (_name, element, box) => {
    const { container } = render(element)
    const input = screen.getByLabelText('Field', { selector: 'input' })
    expect(box(input).className).toMatch(/focus(-visible|-within)?:outline-transparent/)
    expect(container.innerHTML).not.toContain('outline-none')
  })

  test('the focused OtpInput box keeps one too', async () => {
    const { container } = render(<Otp />)
    await userEvent.click(screen.getByRole('textbox'))
    await waitFor(() => expect(container.querySelectorAll('.outline-transparent')).toHaveLength(1))
  })

  const redBoxes = (container: HTMLElement) => container.querySelectorAll('.border-danger').length

  test('a disabled OtpInput is never red', () => {
    const { container } = render(
      <Field label="Code" error="Expired">
        <Otp disabled invalid />
      </Field>,
    )
    expect(redBoxes(container)).toBe(0)
  })

  test('an enabled OtpInput is red inside a Field with an error, unless told otherwise', () => {
    const { container, rerender } = render(
      <Field label="Code" error="Wrong">
        <Otp />
      </Field>,
    )
    expect(redBoxes(container)).toBe(6)
    rerender(
      <Field label="Code" error="Wrong">
        <Otp invalid={false} />
      </Field>,
    )
    expect(redBoxes(container)).toBe(0)
  })
})

describe('PasswordInput', () => {
  test('shows and hides the password with a named button', async () => {
    render(<PasswordInput aria-label="Password" showLabel="Show password" hideLabel="Hide password" />)
    const input = screen.getByLabelText('Password', { selector: 'input' })
    expect(input.getAttribute('type')).toBe('password')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(input.getAttribute('type')).toBe('text')
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(input.getAttribute('type')).toBe('password')
  })

  test('cannot be revealed while disabled', () => {
    render(<PasswordInput disabled showLabel="Show" hideLabel="Hide" />)
    expect(screen.getByRole<HTMLButtonElement>('button').disabled).toBe(true)
  })
})

describe('OtpInput', () => {
  test('is a numeric one-time code input', () => {
    render(<Otp />)
    const input = screen.getByRole('textbox')
    expect(input.getAttribute('inputmode')).toBe('numeric')
    expect(input.getAttribute('autocomplete')).toBe('one-time-code')
  })

  test.each(['٤٨٢١٩٣', '۴۸۲۱۹۳', '482 193'])('takes Latin digits when %s is pasted', (text) => {
    const onChange = vi.fn()
    render(<Otp onChange={onChange} />)
    fireEvent.paste(screen.getByRole('textbox'), { clipboardData: { getData: () => text } })
    expect(onChange).toHaveBeenCalledExactlyOnceWith('482193')
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('482193')
  })

  test('turns typed Arabic digits into Latin ones and drops everything else', async () => {
    const onChange = vi.fn()
    render(<Otp onChange={onChange} />)
    await userEvent.type(screen.getByRole('textbox'), '٤a8-')
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('48')
    expect(onChange).toHaveBeenLastCalledWith('48')
  })

  test('gives a form library its ref and blur', async () => {
    const ref = createRef<HTMLInputElement>()
    const onBlur = vi.fn()
    render(<Otp ref={ref} onBlur={onBlur} />)
    expect(ref.current).toBe(screen.getByRole('textbox'))
    act(() => ref.current!.focus())
    await userEvent.tab()
    expect(onBlur).toHaveBeenCalledOnce()
  })

  test('can be invalid or disabled', () => {
    render(<Otp invalid disabled />)
    const input = screen.getByRole<HTMLInputElement>('textbox')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.disabled).toBe(true)
  })
})

describe('LanguageToggle', () => {
  test.each([
    ['ar', 'EN', 'English', 'en'],
    ['en', 'ع', 'العربية', 'ar'],
  ] as const)('in %s offers %s and asks for the other language', async (locale, text, name, next) => {
    const onChange = vi.fn()
    render(<LanguageToggle locale={locale} onChange={onChange} />)
    const button = screen.getByRole('button', { name })
    expect(button.textContent).toBe(text)
    expect(button.getAttribute('lang')).toBe(next)
    await userEvent.click(button)
    expect(onChange).toHaveBeenCalledWith(next)
  })

  test('keeps its name and ignores presses while the choice is being saved', async () => {
    const onChange = vi.fn()
    render(<LanguageToggle locale="ar" onChange={onChange} pending />)
    const button = screen.getByRole('button', { name: 'English' })
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.textContent).toBe('')
    await userEvent.click(button)
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('PageHeader', () => {
  test('has a named back button, a heading and the end slot', async () => {
    const onBack = vi.fn()
    render(<PageHeader title="Cart" backLabel="Back" onBack={onBack} end={<button>Search</button>} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Cart' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Search' })).toBeDefined()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(onBack).toHaveBeenCalledOnce()
  })

  test('lines the back arrow up with the page edge when there is no card around it', () => {
    const { rerender } = render(<PageHeader backLabel="Back" onBack={() => {}} />)
    expect(screen.getByRole('button').className).toContain('-ms-2')
    rerender(<PageHeader title="Cart" backLabel="Back" onBack={() => {}} />)
    expect(screen.getByRole('button').className).not.toContain('-ms-2')
  })

  test('has no back button or heading when there is nothing to show', () => {
    render(<PageHeader backLabel="Back" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('heading')).toBeNull()
  })
})

describe('RadioGroup', () => {
  function Sizes({ error }: { error?: string }) {
    return (
      <RadioGroup title="Size" hint="Pick 1" badge="Required" error={error}>
        <RadioGroupItem value="s">Small</RadioGroupItem>
        <RadioGroupItem value="m" extra="+EGP 15">
          Medium
        </RadioGroupItem>
        <RadioGroupItem value="l" disabled>
          Large
        </RadioGroupItem>
      </RadioGroup>
    )
  }

  test('is named by its title, and a whole row selects its option', async () => {
    render(<Sizes />)
    const group = screen.getByRole('radiogroup', { name: 'Size' })
    expect(document.getElementById(group.getAttribute('aria-describedby')!)?.textContent).toBe('Pick 1')
    await userEvent.click(screen.getByText('+EGP 15'))
    expect(screen.getByRole('radio', { name: /Medium/ }).getAttribute('aria-checked')).toBe('true')
  })

  test('does not select a disabled option', async () => {
    render(<Sizes />)
    await userEvent.click(screen.getByText('Large'))
    expect(screen.getByRole('radio', { name: 'Large' }).getAttribute('aria-checked')).toBe('false')
  })

  test('announces its error', () => {
    render(<Sizes error="Choose a size" />)
    const group = screen.getByRole('radiogroup')
    expect(group.getAttribute('aria-invalid')).toBe('true')
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('Choose a size')
    expect(group.getAttribute('aria-describedby')).toBe(alert.id)
  })
})

describe('Badge and EmptyState', () => {
  test('show their text, and their icons stay silent', () => {
    const { container } = render(
      <>
        <Badge variant="soon">Soon</Badge>
        <EmptyState icon={Search} title="No results" description="Try another word" action={<Button>Clear</Button>} />
      </>,
    )
    expect(screen.getByText('Soon')).toBeDefined()
    expect(screen.getByRole('heading', { name: 'No results' })).toBeDefined()
    expect(screen.getByText('Try another word')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDefined()
    const icons = [...container.querySelectorAll('svg')]
    expect(icons).toHaveLength(2)
    expect(icons.every((icon) => icon.getAttribute('aria-hidden') === 'true')).toBe(true)
  })
})

describe('EmptyState size', () => {
  test('follows the design: a section by default, a card, or the heading of a whole page', () => {
    const { rerender } = render(<EmptyState icon={Search} title="Empty" description="Nothing" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Empty' }).className).toContain('text-h3')
    rerender(<EmptyState size="card" icon={Search} title="Guest" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Guest' }).className).toContain('text-title font-extrabold')
    rerender(<EmptyState size="page" icon={Search} title="Suspended" description="Call us" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Suspended' }).className).toContain('text-h2')
    expect(screen.getByText('Call us').className).toContain('text-body')
  })
})

describe('Toaster', () => {
  beforeAll(() => {
    window.matchMedia ??= vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} })
  })
  afterEach(() => {
    act(() => {
      toast.dismiss()
    })
  })

  test('takes its region name from the caller', () => {
    render(<Toaster dir="rtl" containerAriaLabel="الإشعارات" />)
    expect(screen.getByRole('region', { name: /^الإشعارات/ })).toBeDefined()
  })

  test('adds passed options and icons to its own instead of replacing them', async () => {
    render(
      <Toaster
        dir="ltr"
        containerAriaLabel="Notifications"
        icons={{ info: <span /> }}
        toastOptions={{ duration: 100000, classNames: { title: 'underline' } }}
      />,
    )
    act(() => {
      toast.success('Saved')
    })
    const title = await screen.findByText('Saved')
    expect(title.className).toContain('underline')
    expect(title.className).toContain('text-option')
    const item = title.closest('[data-sonner-toast]')!
    expect(item.className).toContain('bg-navy-800')
    expect(item.querySelector('svg.text-teal-300')).not.toBeNull()
  })

  test('shows a message with its action, in the given direction', async () => {
    const undo = vi.fn()
    render(<Toaster dir="rtl" containerAriaLabel="Notifications" />)
    act(() => {
      toast.success('Added to cart', { action: { label: 'Undo', onClick: undo } })
    })
    const message = await screen.findByText('Added to cart')
    expect(directionOf(message)).toBe('rtl')
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledOnce()
  })
})

describe('Popover', () => {
  function Menu({ place = 'below' }: { place?: 'below' | 'beside' }) {
    const [isOpen, setIsOpen] = useState(false)
    return (
      <>
        <Popover open={isOpen} onOpenChange={setIsOpen} trigger={<button type="button">Open</button>} title="A list" place={place}>
          <button type="button">A line</button>
        </Popover>
        <input aria-label="Beside it" />
      </>
    )
  }

  test('has a name, and leaves the page behind it usable', async () => {
    render(<Menu />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByRole('dialog', { name: 'A list' }).textContent).toBe('A listA line')
    expect(document.activeElement?.textContent).toBe('A line')
    // A dialog over the page would hide this from everybody who cannot see.
    await userEvent.click(screen.getByLabelText('Beside it'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test.each([['rtl', 'left'], ['ltr', 'right']] as const)('stands after its button in %s', async (dir, side) => {
    render(<DirectionProvider dir={dir}><Menu place="beside" /></DirectionProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(screen.getByRole('dialog').getAttribute('data-side')).toBe(side))
  })
})
