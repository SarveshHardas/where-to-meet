import { getSessionUser } from '@/lib/auth'
import { Navbar } from '@/components/landing/Navbar'
import { HeroSection } from '@/components/landing/HeroSection'
import { HowItWorks } from '@/components/landing/HowItWorks'
import { ProductDemo } from '@/components/landing/ProductDemo'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { FinalCTA } from '@/components/landing/FinalCTA'
import { Footer } from '@/components/landing/Footer'

export default async function HomePage() {
  const user = await getSessionUser()

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar isAuthenticated={Boolean(user)} />
      <main className="flex-1">
        <HeroSection />
        <HowItWorks />
        <ProductDemo />
        <FeaturesSection />
        <FinalCTA isAuthenticated={Boolean(user)} />
      </main>
      <Footer />
    </div>
  )
}
