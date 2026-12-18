import type { ReactNode } from 'react'
import {
  BinIcon,
  CalendarIcon,
  HomeIcon,
  MailIcon,
  StarIcon,
  TagIcon,
  TemplateIcon,
  UserIcon,
  WalletIcon,
} from '@/components/icons.tsx'
import { hashOf, type Route } from '@/app/routes.ts'

interface SettingsEntry {
  label: string
  description: string
  icon: ReactNode
  route: Route
}

function entries(isOwner: boolean): SettingsEntry[] {
  const list: SettingsEntry[] = [
    {
      label: 'Profilo',
      description: 'Nome, fuso orario, password',
      icon: <UserIcon />,
      route: { name: 'profile' },
    },
    {
      label: 'Casa',
      description: 'Nome della casa e chi ci vive',
      icon: <HomeIcon />,
      route: { name: 'house' },
    },
    {
      label: 'Categorie',
      description: 'Reparti della spesa: nome, emoji, colore, ordine',
      icon: <TagIcon />,
      route: { name: 'categories' },
    },
    {
      label: 'Prodotti frequenti',
      description: 'Da qui arrivano i suggerimenti: correggi o dimentica',
      icon: <StarIcon />,
      route: { name: 'products' },
    },
    {
      label: 'Calendari',
      description: 'Nome, emoji, colore, chi lo vede, eventi da spuntare',
      icon: <CalendarIcon />,
      route: { name: 'calendars' },
    },
    {
      label: 'Differenziata',
      description: 'Tipi di rifiuto: nome, emoji, colore, istruzioni, ordine',
      icon: <BinIcon />,
      route: { name: 'wasteTypes' },
    },
    {
      label: 'Categorie delle spese',
      description: 'Spese: nome, emoji, colore, ordine e budget mensile',
      icon: <WalletIcon />,
      route: { name: 'expenseCategories' },
    },
    {
      label: 'Modelli',
      description: 'Liste, eventi, progetti e calendari pronti da riusare',
      icon: <TemplateIcon />,
      route: { name: 'templates' },
    },
  ]
  if (isOwner) {
    list.push({
      label: 'Invita',
      description: 'Codice per far entrare qualcuno in casa',
      icon: <MailIcon />,
      route: { name: 'invite' },
    })
  }
  return list
}

/** List of the settings pages, like the settings of a phone. */
export function SettingsScreen({ isOwner }: { isOwner: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {entries(isOwner).map((entry) => (
        <li key={entry.label}>
          <a
            href={hashOf(entry.route)}
            className="flex min-h-11 items-center gap-3 rounded-lg bg-white px-3 py-3 ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
          >
            <span className="text-teal-800">{entry.icon}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium">{entry.label}</span>
              <span className="text-sm text-slate-600">
                {entry.description}
              </span>
            </span>
            <span aria-hidden="true" className="text-slate-400">
              ›
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

/** "‹ Impostazioni" at the top of each settings page. */
export function BackToSettings() {
  return (
    <a
      href={hashOf({ name: 'settings' })}
      className="mb-4 inline-block text-sm text-teal-800 underline underline-offset-2"
    >
      ‹ Impostazioni
    </a>
  )
}
