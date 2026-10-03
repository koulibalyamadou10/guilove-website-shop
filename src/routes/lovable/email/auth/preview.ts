import * as React from 'react'
import { render } from '@react-email/render'
import { createFileRoute } from '@tanstack/react-router'
import { CodeEmail } from '@/lib/email-templates/code-email'

const EMAIL_TEMPLATES: Record<string, React.ComponentType<any>> = {
  signup: CodeEmail, invite: CodeEmail, magiclink: CodeEmail, recovery: CodeEmail, email_change: CodeEmail, reauthentication: CodeEmail,
}
const SAMPLE_PROJECT_URL = "https://guilove.shop"
const SAMPLE_DATA: Record<string, object> = {
  signup: { title: 'Bienvenue sur GuiLove Gifts 🎁', intro: 'Merci d’avoir créé votre compte GuiLove Gifts. Pour protéger votre compte et terminer votre inscription, confirmez votre adresse e-mail en saisissant ce code sur GuiLove.shop :', token: '123456', after: 'Après confirmation, vous pourrez créer votre code personnel à 5 chiffres et accéder à GuiLove.shop.', footer: 'Si vous n’êtes pas à l’origine de cette inscription, ignorez simplement cet e-mail.' },
  invite: { title: 'Rejoignez l’équipe GuiLove Gifts', intro: 'Vous avez été invité à rejoindre GuiLove.shop.', buttonLabel: 'Accepter l’invitation', buttonUrl: SAMPLE_PROJECT_URL },
  magiclink: { title: 'Votre code de connexion', intro: 'Voici votre code de connexion :', token: '123456' },
  recovery: { title: 'Mot de passe oublié', intro: 'Saisissez ce code sur GuiLove.shop pour choisir un nouveau mot de passe :', token: '123456' },
  email_change: { title: 'Changement d’adresse e-mail', intro: 'Saisissez ce code dans Mon profil pour valider votre nouvelle adresse :', token: '123456' },
  reauthentication: { title: 'Code de sécurité', intro: 'Saisissez ce code pour confirmer votre action sur GuiLove.shop :', token: '123456' },
}

export const Route = createFileRoute("/lovable/email/auth/preview")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env['LOVABLE_API_KEY']

        if (!apiKey) {
          return Response.json(
            { error: 'Server configuration error' },
            { status: 500 }
          )
        }

        // Verify the caller is authorized with LOVABLE_API_KEY
        const authHeader = request.headers.get('Authorization')
        if (!authHeader || authHeader !== `Bearer ${apiKey}`) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 })
        }

        let type: string
        try {
          const body = await request.json()
          type = body.type
        } catch {
          return Response.json(
            { error: 'Invalid JSON in request body' },
            { status: 400 }
          )
        }

        const EmailTemplate = EMAIL_TEMPLATES[type]

        if (!EmailTemplate) {
          return Response.json(
            { error: `Unknown email type: ${type}` },
            { status: 400 }
          )
        }

        const sampleData = SAMPLE_DATA[type] || {}
        const html = await render(React.createElement(EmailTemplate, sampleData))

        return new Response(html, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        })
      },
    },
  },
})
