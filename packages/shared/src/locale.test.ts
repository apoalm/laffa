import { describe, expect, it } from 'vitest'

import { directionOf, joinList, nameIn, resolveLocale, textDirection } from './locale'

describe('directionOf', () => {
  it('maps each locale to its direction', () => {
    expect(directionOf('ar')).toBe('rtl')
    expect(directionOf('en')).toBe('ltr')
  })
})

describe('resolveLocale', () => {
  it('takes the cookie, then the profile, then the fallback, then Arabic', () => {
    expect(resolveLocale({ cookie: 'en', profile: 'ar', fallback: 'ar' })).toBe('en')
    expect(resolveLocale({ cookie: null, profile: 'en', fallback: 'ar' })).toBe('en')
    expect(resolveLocale({ cookie: 'fr', profile: null, fallback: 'en' })).toBe('en')
    expect(resolveLocale({})).toBe('ar')
  })
})

it('picks the name of a language', () => {
  const center = { nameAr: 'القوصية', nameEn: 'El Qusiya' }
  expect([nameIn('ar', center), nameIn('en', center)]).toEqual(['القوصية', 'El Qusiya'])
})

it('joins a list with the comma of the language', () => {
  expect([joinList('ar', ['سباك', 'تكييف']), joinList('en', ['Plumber', 'AC repair'])]).toEqual(['سباك، تكييف', 'Plumber, AC repair'])
})

it('reads an Arabic sentence as one, also if it begins with a Latin name', () => {
  expect(['Panadol علبة 24 خلصت', 'تمام', 'OK, thanks', '48', ''].map(textDirection)).toEqual(['rtl', 'rtl', 'auto', 'auto', 'auto'])
})
