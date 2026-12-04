import { useState } from 'react'
import { Page } from '@/components/Page.tsx'
import type { AuthUser, HouseholdWithMembers, Profile } from '@/data/types.ts'
import { HouseholdSection } from '@/features/household/HouseholdSection.tsx'
import { InviteSection } from '@/features/invites/InviteSection.tsx'
import { ProfileSection } from '@/features/profile/ProfileSection.tsx'

type Tab = 'house' | 'profile' | 'invite'

const TAB_LABELS: Record<Tab, string> = {
  house: 'Casa',
  profile: 'Profilo',
  invite: 'Invita',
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
  const [tab, setTab] = useState<Tab>('house')
  const isOwner = household.members.some(
    (member) => member.userId === user.id && member.role === 'owner',
  )
  const tabs: Tab[] = isOwner
    ? ['house', 'profile', 'invite']
    : ['house', 'profile']

  return (
    <Page title={`Ciao, ${profile.displayName ?? ''}`}>
      <nav
        aria-label="Sezioni"
        className="mb-6 flex gap-1 rounded-lg bg-slate-100 p-1"
      >
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            aria-current={tab === item ? 'page' : undefined}
            onClick={() => setTab(item)}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${
              tab === item ? 'bg-white shadow-sm' : 'text-slate-600'
            }`}
          >
            {TAB_LABELS[item]}
          </button>
        ))}
      </nav>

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
