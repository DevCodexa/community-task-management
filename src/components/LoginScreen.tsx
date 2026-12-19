import React from 'react'
import { LoginForm } from './LoginForm'
import { LoginOrbit } from './LoginOrbit'

export const LoginScreen: React.FC = () => {
  return (
    <div className="relative flex min-h-screen w-full bg-coal-900">
      {/* Sol Panel - Görsel */}
      <div className="ttc-login-panel relative hidden w-1/2 overflow-hidden md:flex">
        <div className="absolute inset-0 mesh-gradient" />
        
        <LoginOrbit />

        {/* Alt metin */}
        <div className="absolute bottom-10 left-10">
          <p className="text-xs text-silver-700">
            Turkish Tech Community · Topluluk Yönetimi
          </p>
        </div>
      </div>

      {/* Sağ Panel - Form */}
      <div className="ttc-login-panel relative flex min-w-0 w-full flex-col items-center justify-center overflow-hidden px-6 py-12 md:w-1/2 md:px-12 lg:px-20">
        <div className="absolute inset-0 mesh-gradient pointer-events-none"/>
        <LoginOrbit networkOnly />
        <div className="ttc-login-form-content relative z-10 w-full min-w-0 max-w-sm">
          {/* Logo / Marka */}
          <div className="mb-12 flex items-center gap-3">
            <div className="flex h-10 w-20 items-center justify-center">
              <img src="/branding/ttc-logo.png" alt="TTC" className="h-full w-full object-contain" />
            </div>
            <span className="font-display text-sm font-semibold tracking-wide text-silver-300">
              Turkish Tech Community
            </span>
          </div>

          <LoginForm />
        </div>
      </div>
    </div>
  )
}
