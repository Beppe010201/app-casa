// Layout of the signed-in app: menu, top bar on the phone, page content.
//
//   phone:        [☰ Title] on top; the menu is a panel (MobileMenu)
//   wide screen:  menu always visible on the left, content on the right

import { useEffect, useRef } from 'react'
import { ErrorBoundary } from '@/components/ErrorBoundary.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import type { AuthUser, HouseholdWithMembers, Profile } from '@/data/types.ts'
import {
  CalendarFieldsSection,
  CalendarSection,
  CalendarsSettingsSection,
} from '@/features/calendar/CalendarSection.tsx'
import {
  WasteSection,
  WasteTypesSettingsSection,
} from '@/features/waste/WasteSection.tsx'
import {
  ExpenseCategoriesSettingsSection,
  ExpensesSection,
} from '@/features/expenses/ExpensesSection.tsx'
import { hasBudgetAlert } from '@/features/expenses/expensesState.ts'
import { useExpenses } from '@/features/expenses/useExpenses.ts'
import { ProjectsSection } from '@/features/projects/ProjectsSection.tsx'
import { HouseholdSection } from '@/features/household/HouseholdSection.tsx'
import { InviteSection } from '@/features/invites/InviteSection.tsx'
import { ProfileSection } from '@/features/profile/ProfileSection.tsx'
import {
  BackToSettings,
  SettingsScreen,
} from '@/features/settings/SettingsScreen.tsx'
import {
  CategoriesSection,
  ProductsSection,
  ShoppingSection,
  TemplatesSection,
} from '@/features/shopping/ShoppingSection.tsx'
import { MobileMenu } from './MobileMenu.tsx'
import { NavMenu } from './NavMenu.tsx'
import { currentMonth } from '@/lib/expenses/summary.ts'
import { hashOf, titleOf, type Route } from './routes.ts'
import { useRoute } from './useRoute.ts'

interface AppShellProps {
  user: AuthUser
  profile: Profile
  household: HouseholdWithMembers
  onChanged: () => void
}

export function AppShell({
  user,
  profile,
  household,
  onChanged,
}: AppShellProps) {
  const requested = useRoute()
  const isOwner = household.members.some(
    (member) => member.userId === user.id && member.role === 'owner',
  )
  // Only owners may invite: anyone else asking for it sees the settings list
  const route: Route =
    requested.name === 'invite' && !isOwner ? { name: 'settings' } : requested
  const title = titleOf(route)
  const heading = useRef<HTMLHeadingElement>(null)
  // The expenses are read once for the whole app: the menu shows a dot when
  // a budget of this month is near or over
  const expenses = useExpenses(user.id, household.household.id)
  const budgetAlert = hasBudgetAlert(expenses.state, currentMonth())

  // On every page change the focus goes to the new title, so screen readers
  // read it (not at the first opening: nothing has been chosen yet)
  const address = hashOf(route)
  const firstPage = useRef(address)
  useEffect(() => {
    if (address === firstPage.current) return
    firstPage.current = ''
    heading.current?.focus()
  }, [address])

  const menuProps = {
    route,
    householdName: household.household.name,
    displayName: profile.displayName ?? '',
    userId: user.id,
    alerts: budgetAlert ? (['expenses'] as const) : [],
  }

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 lg:flex">
      <button
        type="button"
        onClick={() => heading.current?.focus()}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Vai al contenuto
      </button>

      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh lg:w-64 lg:shrink-0 lg:border-r lg:border-slate-200 lg:bg-white">
        <NavMenu {...menuProps} />
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-slate-200 bg-white px-2 lg:hidden">
          <MobileMenu {...menuProps} />
          {/* The same title is the <h1> below, read by screen readers */}
          <span aria-hidden="true" className="truncate text-lg font-semibold">
            {title}
          </span>
        </header>

        <main className="mx-auto w-full max-w-2xl px-3 py-4 sm:p-4 lg:px-8 lg:py-8">
          <h1
            ref={heading}
            tabIndex={-1}
            className="sr-only outline-none lg:not-sr-only lg:mb-6 lg:block lg:text-2xl lg:font-semibold"
          >
            {title}
          </h1>

          <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200 sm:p-4 lg:p-6">
            {/* An error in a page leaves the menu usable; another page tries again */}
            <ErrorBoundary resetKey={address}>
              {(route.name === 'lists' ||
                route.name === 'list' ||
                route.name === 'listFields') && (
                <ShoppingSection
                  userId={user.id}
                  householdId={household.household.id}
                  listId={route.name === 'lists' ? null : route.listId}
                  fieldsPage={route.name === 'listFields'}
                />
              )}
              {(route.name === 'calendar' ||
                route.name === 'event' ||
                route.name === 'newEvent') && (
                <CalendarSection
                  userId={user.id}
                  householdId={household.household.id}
                  route={route}
                  members={household.members}
                />
              )}
              {(route.name === 'waste' ||
                route.name === 'wasteType' ||
                route.name === 'newWasteRule' ||
                route.name === 'wasteEvent') && (
                <WasteSection
                  userId={user.id}
                  householdId={household.household.id}
                  route={route}
                  members={household.members}
                />
              )}
              {(route.name === 'projects' ||
                route.name === 'project' ||
                route.name === 'newProject') && (
                <ProjectsSection
                  userId={user.id}
                  householdId={household.household.id}
                  route={route}
                  members={household.members}
                />
              )}
              {(route.name === 'expenses' ||
                route.name === 'expenseMonths' ||
                route.name === 'expense' ||
                route.name === 'newExpense') && (
                <ExpensesSection
                  householdId={household.household.id}
                  route={route}
                  members={household.members}
                  data={expenses}
                />
              )}
              {route.name === 'settings' && (
                <SettingsScreen isOwner={isOwner} />
              )}
              {route.name === 'profile' && (
                <>
                  <BackToSettings />
                  <OnlineOnly what="modificare il profilo o uscire">
                    <ProfileSection
                      profile={profile}
                      email={user.email}
                      onChanged={onChanged}
                    />
                  </OnlineOnly>
                </>
              )}
              {route.name === 'house' && (
                <>
                  <BackToSettings />
                  <OnlineOnly what="modificare la casa">
                    <HouseholdSection
                      // Reset the form when the name changes elsewhere
                      key={household.household.name}
                      data={household}
                      myUserId={user.id}
                      canEdit={isOwner}
                      onChanged={onChanged}
                    />
                  </OnlineOnly>
                </>
              )}
              {route.name === 'categories' && (
                <>
                  <BackToSettings />
                  <CategoriesSection
                    userId={user.id}
                    householdId={household.household.id}
                  />
                </>
              )}
              {route.name === 'products' && (
                <>
                  <BackToSettings />
                  <ProductsSection
                    userId={user.id}
                    householdId={household.household.id}
                  />
                </>
              )}
              {route.name === 'templates' && (
                <>
                  <BackToSettings />
                  <TemplatesSection
                    userId={user.id}
                    householdId={household.household.id}
                  />
                </>
              )}
              {route.name === 'calendars' && (
                <>
                  <BackToSettings />
                  <CalendarsSettingsSection
                    userId={user.id}
                    householdId={household.household.id}
                  />
                </>
              )}
              {route.name === 'calendarFields' && (
                <CalendarFieldsSection
                  userId={user.id}
                  householdId={household.household.id}
                  calendarId={route.calendarId}
                />
              )}
              {route.name === 'wasteTypes' && (
                <>
                  <BackToSettings />
                  <WasteTypesSettingsSection
                    userId={user.id}
                    householdId={household.household.id}
                  />
                </>
              )}
              {route.name === 'expenseCategories' && (
                <>
                  <BackToSettings />
                  <ExpenseCategoriesSettingsSection
                    householdId={household.household.id}
                    data={expenses}
                  />
                </>
              )}
              {route.name === 'invite' && (
                <>
                  <BackToSettings />
                  <OnlineOnly what="creare un invito">
                    <InviteSection timeZone={profile.timezone} />
                  </OnlineOnly>
                </>
              )}
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  )
}
