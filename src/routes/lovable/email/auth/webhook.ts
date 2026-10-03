import * as React from 'react'
import { createAuthEmailHandler } from '@lovable.dev/email-js'
import { createFileRoute } from '@tanstack/react-router'
import { CodeEmail } from '@/lib/email-templates/code-email'
import { InviteEmail } from '@/lib/email-templates/invite'
import { ReauthenticationEmail } from '@/lib/email-templates/reauthentication'

// Configuration
const SITE_NAME = "GuiLove Gifts"
const SENDER_DOMAIN = "notify.guilove.shop"
const ROOT_DOMAIN = "guilove.shop"
const FROM_DOMAIN = "guilove.shop"
const SITE_URL = `https://${ROOT_DOMAIN}`

// The SDK handler owns verification, dispatch, and retry semantics; this file
// owns only the email decisions: subjects, templates, and per-type props.
export const Route = createFileRoute("/lovable/email/auth/webhook")({
  server: {
    handlers: {
      POST: ({ request }) => {
        const handler = createAuthEmailHandler({
          apiKey: process.env['LOVABLE_API_KEY']!,
          from: `${SITE_NAME} <noreply@${FROM_DOMAIN}>`,
          senderDomain: SENDER_DOMAIN,
          sendUrl: process.env['LOVABLE_SEND_URL'],
          emails: {
            signup: {
              subject: 'Votre code de vérification GuiLove.shop',
              render: (data) =>
                React.createElement(CodeEmail, {
                  title: 'Vérifiez votre adresse e-mail',
                  intro: 'Bienvenue sur GuiLove.shop ! Saisissez ce code pour vérifier votre adresse et activer votre compte :',
                  token: data.token ?? '',
                }),
            },
            invite: {
              subject: "Vous êtes invité sur GuiLove.shop",
              render: (data) =>
                React.createElement(InviteEmail, {
                  siteName: SITE_NAME,
                  siteUrl: SITE_URL,
                  confirmationUrl: data.url,
                }),
            },
            magiclink: {
              subject: 'Votre code de connexion GuiLove.shop',
              render: (data) =>
                React.createElement(CodeEmail, {
                  title: 'Votre code de connexion',
                  intro: 'Voici votre code de connexion :',
                  token: data.token ?? '',
                }),
            },
            recovery: {
              subject: 'Réinitialisation de votre mot de passe',
              render: (data) =>
                React.createElement(CodeEmail, {
                  title: 'Mot de passe oublié',
                  intro: 'Saisissez ce code sur GuiLove.shop pour choisir un nouveau mot de passe :',
                  token: data.token ?? '',
                }),
            },
            email_change: {
              subject: 'Confirmez votre nouvelle adresse e-mail',
              render: (data) =>
                React.createElement(CodeEmail, {
                  title: 'Changement d’adresse e-mail',
                  intro: `Une demande de changement d’adresse a été faite pour votre compte GuiLove.shop (${data.old_email ?? data.email} → ${data.new_email ?? ''}). Saisissez ce code dans Mon profil :`,
                  token: (data.email === data.new_email ? data.new_token : data.token) ?? data.token ?? data.new_token ?? '',
                }),
            },
            reauthentication: {
              subject: 'Votre code de sécurité GuiLove.shop',
              render: (data) =>
                React.createElement(CodeEmail, {
                  title: 'Code de sécurité',
                  intro: 'Saisissez ce code pour confirmer votre action sur GuiLove.shop :',
                  token: data.token ?? '',
                }),
            },
          },
        })
        return handler(request)
      },
    },
  },
})
