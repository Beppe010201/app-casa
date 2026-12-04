import { useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { Page } from '@/components/Page.tsx'
import { authRepo } from '@/data/authRepo.ts'
import { JoinScreen } from '@/features/auth/JoinScreen.tsx'
import { SignInScreen } from '@/features/auth/SignInScreen.tsx'
import { HomeScreen } from '@/features/home/HomeScreen.tsx'
import { ChooseNameScreen } from '@/features/onboarding/ChooseNameScreen.tsx'
import { CreateHouseholdScreen } from '@/features/onboarding/CreateHouseholdScreen.tsx'
import { useAppState } from './useAppState.ts'

function SignedOut() {
  const [joining, setJoining] = useState(false)
  return joining ? (
    <JoinScreen onBack={() => setJoining(false)} />
  ) : (
    <SignInScreen onJoin={() => setJoining(true)} />
  )
}

function App() {
  const { user, data, screen, loadError, reload } = useAppState()

  if (loadError && user) {
    return (
      <Page title="Casa">
        <div className="flex flex-col gap-4">
          <Notice kind="error">{loadError}</Notice>
          <div className="flex gap-2">
            <Button onClick={reload}>Riprova</Button>
            <Button variant="secondary" onClick={() => void authRepo.signOut()}>
              Esci
            </Button>
          </div>
        </div>
      </Page>
    )
  }

  switch (screen) {
    case 'loading':
      return (
        <main className="flex min-h-dvh items-center justify-center bg-slate-50 text-slate-500">
          <p role="status">Caricamento…</p>
        </main>
      )
    case 'signedOut':
      return <SignedOut />
    case 'chooseName':
      return <ChooseNameScreen onDone={reload} />
    case 'createHousehold':
      return <CreateHouseholdScreen onDone={reload} />
    case 'home':
      // nextScreen returns 'home' only when all three are loaded
      return user && data?.household ? (
        <HomeScreen
          user={user}
          profile={data.profile}
          household={data.household}
          onChanged={reload}
        />
      ) : null
  }
}

export default App
