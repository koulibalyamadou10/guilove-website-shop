import * as React from 'react'
import { Body, Button, Container, Head, Heading, Hr, Html, Img, Preview, Section, Text } from '@react-email/components'

export const LOGO_URL = 'https://guilove.shop/__l5e/assets-v1/719ab1f2-daf3-4a1c-b18c-90ea6e55b8d8/guilove-email-logo.png'

interface CodeEmailProps {
  title: string
  intro: string
  token?: string
  after?: string
  buttonLabel?: string
  buttonUrl?: string
  footer?: string
}

/** Shared GuiLove Gifts layout for every auth email: logo, title, code or button, security note, slogan. */
export const CodeEmail = ({ title, intro, token, after, buttonLabel, buttonUrl, footer }: CodeEmailProps) => (
  <Html lang="fr" dir="ltr">
    <Head />
    <Preview>{token ? `${title} — code ${token}` : title}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={{ textAlign: 'center' as const, margin: '0 0 20px' }}>
          <Img src={LOGO_URL} width="96" height="96" alt="GuiLove Gifts" style={{ margin: '0 auto', borderRadius: '20px' }} />
        </Section>
        <Heading style={h1}>{title}</Heading>
        <Text style={text}>{intro}</Text>
        {token && <Section style={codeBox}><Text style={code}>{token}</Text></Section>}
        {buttonUrl && (
          <Section style={{ textAlign: 'center' as const, margin: '0 0 24px' }}>
            <Button href={buttonUrl} style={button}>{buttonLabel ?? 'Continuer'}</Button>
          </Section>
        )}
        {after && <Text style={text}>{after}</Text>}
        {token && <Text style={small}>Ce code expire dans quelques minutes et ne peut être utilisé qu’une seule fois. Ne le communiquez à personne, même à GuiLove Team.</Text>}
        <Text style={small}>{footer ?? 'Si vous n’êtes pas à l’origine de cette demande, ignorez simplement cet e-mail.'}</Text>
        <Hr style={{ borderColor: '#f3d6dd', margin: '28px 0 16px' }} />
        <Text style={slogan}>GuiLove Gifts – Offrez plus qu’un cadeau, offrez une émotion.</Text>
        <Text style={site}>GuiLove.shop</Text>
      </Container>
    </Body>
  </Html>
)

const main = { backgroundColor: '#ffffff', fontFamily: 'Manrope, Helvetica, Arial, sans-serif' }
const container = { padding: '28px 22px', maxWidth: '480px', margin: '0 auto' }
const h1 = { fontFamily: 'Georgia, serif', fontSize: '24px', color: '#1a1014', margin: '0 0 16px', textAlign: 'center' as const }
const text = { fontSize: '15px', color: '#3f3a3c', lineHeight: '1.6', margin: '0 0 20px' }
const small = { fontSize: '13px', color: '#7a7275', lineHeight: '1.5', margin: '0 0 12px' }
const codeBox = { backgroundColor: '#fff1f4', borderRadius: '14px', padding: '6px 0', margin: '0 0 20px', textAlign: 'center' as const }
const code = { fontFamily: 'Courier, monospace', fontSize: '32px', letterSpacing: '8px', fontWeight: 'bold' as const, color: '#be123c', margin: '12px 0' }
const button = { backgroundColor: '#e11d48', color: '#ffffff', fontSize: '15px', fontWeight: 'bold' as const, borderRadius: '999px', padding: '14px 26px', textDecoration: 'none' }
const slogan = { fontSize: '13px', color: '#be123c', textAlign: 'center' as const, margin: '0 0 4px', fontStyle: 'italic' as const }
const site = { fontSize: '12px', color: '#999999', textAlign: 'center' as const, margin: 0 }
