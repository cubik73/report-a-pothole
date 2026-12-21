export type Answers = Record<string, string>
/** Error messages keyed by the id of the input they belong to. */
export type Errors = Record<string, string>

export interface Page {
  slug: string
  title: string
  fields: string[]
  validate: (answers: Answers) => Errors
}

export const sizes: Record<string, string> = {
  small: 'Up to 30cm',
  medium: 'Between 30cm and 1 metre',
  large: 'More than 1 metre',
}

const MAX_LENGTH = 200

function validateLocation(a: Answers): Errors {
  const errors: Errors = {}
  if (!a.road) errors.road = 'Enter a road name or number'
  else if (a.road.length > MAX_LENGTH) errors.road = `Road name or number must be ${MAX_LENGTH} characters or less`
  if (!a.town) errors.town = 'Enter a town, city or village'
  else if (a.town.length > MAX_LENGTH) errors.town = `Town, city or village must be ${MAX_LENGTH} characters or less`

  if (a.latitude || a.longitude) {
    // Bounds roughly cover the UK, which also catches swapped values.
    const coordinate = (field: string, label: string, min: number, max: number) => {
      const value = a[field]
      if (!value) errors[field] = `Enter a ${label}, or leave both coordinates blank`
      else if (!/^[+-]?\d{1,3}(\.\d+)?$/.test(value)) errors[field] = `${label[0]!.toUpperCase()}${label.slice(1)} must be a number, like ${field === 'latitude' ? '53.79648' : '-1.54785'}`
      else if (Number(value) < min || Number(value) > max) errors[field] = `${label[0]!.toUpperCase()}${label.slice(1)} must be between ${min} and ${max}`
    }
    coordinate('latitude', 'latitude', 49, 61)
    coordinate('longitude', 'longitude', -9, 2)
  }
  return errors
}

function validateSize(a: Answers): Errors {
  if (Object.hasOwn(sizes, a.size ?? '')) return {}
  return { size: 'Select how wide the pothole is' }
}

function validateNoticed(a: Answers): Errors {
  const parts = ['day', 'month', 'year']
  const missing = parts.filter((part) => !a[`noticed-${part}`])
  if (missing.length === 3) return { 'noticed-day': 'Enter the date you first noticed the pothole' }
  if (missing.length) {
    return { [`noticed-${missing[0]}`]: `Date you first noticed the pothole must include a ${missing.join(' and ')}` }
  }

  const [day, month, year] = parts.map((part) => a[`noticed-${part}`]!) as [string, string, string]
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  // Date rolls 31 February over to March, so check that it round-trips.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    return { 'noticed-day': 'Date you first noticed the pothole must be a real date' }
  }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format()
  if (iso > today) return { 'noticed-day': 'Date you first noticed the pothole must be today or in the past' }
  return {}
}

function validateEmail(a: Answers): Errors {
  if (a.email && (a.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email))) {
    return { email: 'Enter an email address in the correct format, like name@example.com' }
  }
  return {}
}

export const pages: Page[] = [
  {
    slug: 'location',
    title: 'Where is the pothole?',
    fields: ['road', 'town', 'latitude', 'longitude'],
    validate: validateLocation,
  },
  {
    slug: 'size',
    title: 'How wide is the pothole?',
    fields: ['size'],
    validate: validateSize,
  },
  {
    slug: 'noticed',
    title: 'When did you first notice the pothole?',
    fields: ['noticed-day', 'noticed-month', 'noticed-year'],
    validate: validateNoticed,
  },
  {
    slug: 'email',
    title: 'What is your email address? (optional)',
    fields: ['email'],
    validate: validateEmail,
  },
]

/** A page counts as answered once it has been submitted, so optional questions are still asked. */
export const firstIncomplete = (answers: Answers) =>
  pages.find((page) => page.fields.some((field) => !(field in answers)) || Object.keys(page.validate(answers)).length > 0)

/** Takes only this page's fields from a request body, as trimmed strings. */
export function readFields(page: Page, body: unknown): Answers {
  const input = (body ?? {}) as Record<string, unknown>
  const answers: Answers = {}
  for (const field of page.fields) {
    const value = input[field]
    answers[field] = typeof value === 'string' ? value.trim() : ''
  }
  return answers
}
