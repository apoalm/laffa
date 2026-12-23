// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Search } from 'lucide-react'
import { type ComponentProps, type ReactNode, useState } from 'react'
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
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Send' })
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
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

  test.each(['٤٨٢١٩٣', '۴۸۲۱۹۳', '482 193'])('completes with Latin digits when %s is pasted', async (text) => {
    const onComplete = vi.fn()
    render(<Otp onComplete={onComplete} />)
    fireEvent.paste(screen.getByRole('textbox'), { clipboardData: { getData: () => text } })
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith('482193'))
    expect(onComplete).toHaveBeenCalledOnce()
  })

  test('turns typed Arabic digits into Latin ones and drops everything else', async () => {
    const onChange = vi.fn()
    render(<Otp onChange={onChange} />)
    await userEvent.type(screen.getByRole('textbox'), '٤a8-')
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('48')
    expect(onChange).toHaveBeenLastCalledWith('48')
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

describe('Toaster', () => {
  test('shows a message with its action, in the given direction', async () => {
    window.matchMedia ??= vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} })
    const undo = vi.fn()
    render(<Toaster dir="rtl" />)
    act(() => {
      toast.success('Added to cart', { action: { label: 'Undo', onClick: undo } })
    })
    const message = await screen.findByText('Added to cart')
    expect(directionOf(message)).toBe('rtl')
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledOnce()
  })
})
