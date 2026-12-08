import { Page } from '@/components/Page.tsx'
import { hashOf, type Route } from '@/app/routes.ts'
import { useRoute } from '@/app/useRoute.ts'
import type { AuthUser, HouseholdWithMembers, Profile } from '@/data/types.ts'
import { HouseholdSection } from '@/features/household/HouseholdSection.tsx'
import { InviteSection } from '@/features/invites/InviteSection.tsx'
import { ProfileSection } from '@/features/profile/ProfileSection.tsx'
import { ShoppingSection } from '@/features/shopping/ShoppingSection.tsx'

type Tab = 'shopping' | 'house' | 'profile' | 'invite'

const TABS: Record<Tab, { label: string; route: Route }> = {
  shopping: { label: 'Spesa', route: { name: 'lists' } },
  house: { label: 'Casa', route: { name: 'house' } },
  profile: { label: 'Profilo', route: { name: 'profile' } },
  invite: { label: 'Invita', route: { name: 'invite' } },
}

function tabOf(route: Route): Tab {
  switch (route.name) {
    case 'lists':
    case 'list':
      return 'shopping'
    case 'house':
      return 'house'
    case 'profile':
      return 'profile'
    case 'invite':
      return 'invite'
  }
}

interface HomeScreenProps {
  user: AuthUser
  profile: Profile
  household: HouseholdWithMembers
  onChanged: () => void
}

export function HomeScreen({
  user,
  profile,
  household,
  onChanged,
}: HomeScreenProps) {
  const route = useRoute()
  const isOwner = household.members.some(
    (member) => member.userId === user.id && member.role === 'owner',
  )
  const tabs: Tab[] = isOwner
    ? ['shopping', 'house', 'profile', 'invite']
    : ['shopping', 'house', 'profile']
  // Only owners may invite: anyone else asking for #/invita sees the house
  const requested = tabOf(route)
  const tab = tabs.includes(requested) ? requested : 'house'

  return (
    <Page title={`Ciao, ${profile.displayName ?? ''}`} align="top">
      <nav
        aria-label="Sezioni"
        className="mb-6 flex gap-1 rounded-lg bg-slate-100 p-1"
      >
        {tabs.map((item) => (
          <a
            key={item}
            href={hashOf(TABS[item].route)}
            aria-current={tab === item ? 'page' : undefined}
            className={`flex-1 rounded-md px-2 py-1.5 text-center text-sm font-medium focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none ${
              tab === item ? 'bg-white shadow-sm' : 'text-slate-600'
            }`}
          >
            {TABS[item].label}
          </a>
        ))}
      </nav>

      {tab === 'shopping' && (
        <ShoppingSection
          householdId={household.household.id}
          listId={route.name === 'list' ? route.listId : null}
        />
      )}
      {tab === 'house' && (
        <HouseholdSection
          // Reset the form when the name changes elsewhere
          key={household.household.name}
          data={household}
          myUserId={user.id}
          canEdit={isOwner}
          onChanged={onChanged}
        />
      )}
      {tab === 'profile' && (
        <ProfileSection
          profile={profile}
          email={user.email}
          onChanged={onChanged}
        />
      )}
      {tab === 'invite' && isOwner && (
        <InviteSection timeZone={profile.timezone} />
      )}
    </Page>
  )
}
