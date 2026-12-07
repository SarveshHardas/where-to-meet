'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { supabaseServer } from '@/lib/db'
import {
    clearSession,
    createSession,
    getSessionUser,
    sendPhoneOtp,
    verifyPhoneOtp,
} from '@/lib/auth'

function normalizePhone(raw: string): string | null {
    const cleaned = raw.replace(/[^\d+]/g, '')
    if (/^\+?[1-9]\d{7,14}$/.test(cleaned)) {
        return cleaned.startsWith('+') ? cleaned : `+${cleaned}`
    }
    return null
}

export async function requestOtpAction(phoneInput: string) {
    const phoneNumber = normalizePhone(phoneInput)
    if (!phoneNumber) {
        return {
            ok: false as const,
            error: 'Enter a valid mobile number with country code (e.g. +919876543210).',
        }
    }

    const result = await sendPhoneOtp(phoneNumber)
    if (!result.ok) {
        return {
            ok: false as const,
            error: result.error,
        }
    }

    return {
        ok: true as const,
        phoneNumber,
        devOtp: undefined as string | undefined,
    }
}

export async function verifyOtpAction(phoneInput: string, otpInput: string) {
    const phoneNumber = normalizePhone(phoneInput)
    if (!phoneNumber) {
        return { ok: false as const, error: 'Invalid phone number.' }
    }

    const result = await verifyPhoneOtp(phoneNumber, otpInput)
    if (!result.ok) {
        return { ok: false as const, error: result.error ?? 'OTP verification failed.' }
    }

    const { data: profile, error } = await supabaseServer
        .from('profiles')
        .upsert(
            { phone_number: phoneNumber, updated_at: new Date().toISOString() },
            { onConflict: 'phone_number' }
        )
        .select('id, full_name, username')
        .single<{ id: string; full_name: string | null; username: string | null }>()

    if (error || !profile) {
        return {
            ok: false as const,
            error: error?.message ?? 'Could not create or load your profile.',
        }
    }

    await createSession(profile.id)

    const needsOnboarding = !profile.full_name?.trim() || !profile.username?.trim()
    redirect(needsOnboarding ? '/onboarding' : '/')
}

export async function completeOnboardingAction(formData: FormData) {
    const user = await getSessionUser()
    if (!user) redirect('/login')

    const fullName = String(formData.get('full_name') ?? '').trim()
    const username = String(formData.get('username') ?? '')
        .trim()
        .toLowerCase()

    if (fullName.length < 2) {
        return { error: 'Please enter your full name.' }
    }
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        return {
            error: 'Username must be 3–20 characters (lowercase letters, numbers, or _).',
        }
    }

    const { error } = await supabaseServer
        .from('profiles')
        .update({
            full_name: fullName,
            username,
            updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)

    if (error) {
        if (error.code === '23505') {
            return { error: 'That username is already taken. Try another one.' }
        }
        return { error: 'Could not save your profile. Try again.' }
    }

    revalidatePath('/')
    redirect('/')
}

export async function updateProfileAction(formData: FormData) {
    const user = await getSessionUser()
    if (!user) redirect('/login')

    const fullName = String(formData.get('full_name') ?? '').trim()
    const username = String(formData.get('username') ?? '')
        .trim()
        .toLowerCase()
    const emailRaw = String(formData.get('email') ?? '').trim()
    const email = emailRaw.length > 0 ? emailRaw : null

    if (fullName.length < 2) {
        return { ok: false as const, error: 'Full name is required.' }
    }
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        return {
            ok: false as const,
            error: 'Username must be 3–20 lowercase letters, numbers, or _.',
        }
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return {
            ok: false as const,
            error: 'Enter a valid email address or leave it blank.',
        }
    }

    const { error } = await supabaseServer
        .from('profiles')
        .update({
            full_name: fullName,
            username,
            email,
            updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)

    if (error) {
        if (error.code === '23505') {
            return { ok: false as const, error: 'That username is already in use.' }
        }
        return { ok: false as const, error: 'Failed to update profile.' }
    }

    revalidatePath('/profile')
    revalidatePath('/')
    return { ok: true as const }
}

export async function logoutAction() {
    await clearSession()
    redirect('/login')
}