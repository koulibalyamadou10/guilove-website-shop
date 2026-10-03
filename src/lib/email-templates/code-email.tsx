import * as React from 'react'
import { Body, Container, Head, Heading, Html, Preview, Section, Text } from '@react-email/components'

interface CodeEmailProps {
  title: string
  intro: string
  token: string
  footer?: string
}

export const CodeEmail = ({ title, intro, token, footer }: CodeEmailProps) => (
  <Html lang="fr" dir="ltr">
    <Head />
    <Preview>{`${title} — code ${token}`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>GuiLove.shop</Text>
        <Heading style={h1}>{title}</Heading>
        <Text style={text}>{intro}</Text>
        <Section style={codeBox}><Text style={code}>{token || '—'}</Text></Section>
        <Text style={text}>Ce code expire dans quelques minutes et ne peut être utilisé qu’une seule fois. Ne le communiquez à personne, même à GuiLove Team.</Text>
        <Text style={foot}>{footer ?? 'Si vous n’êtes pas à l’origine de cette demande, ignorez simplement cet e-mail.'}</Text>
      </Container>
    </Body>
  </Html>
)

const main = { backgroundColor: '#ffffff', fontFamily: 'Manrope, Arial, sans-serif' }
const container = { padding: '28px 25px', maxWidth: '480px' }
const brand = { color: '#e11d48', fontSize: '15px', fontWeight: 'bold' as const, margin: '0 0 16px' }
const h1 = { fontFamily: 'Georgia, serif', fontSize: '24px', color: '#1a1014', margin: '0 0 16px' }
const text = { fontSize: '14px', color: '#55575d', lineHeight: '1.6', margin: '0 0 20px' }
const codeBox = { backgroundColor: '#fff1f4', borderRadius: '12px', padding: '6px 0', margin: '0 0 20px', textAlign: 'center' as const }
const code = { fontFamily: 'Courier, monospace', fontSize: '32px', letterSpacing: '8px', fontWeight: 'bold' as const, color: '#be123c', margin: '12px 0' }
const foot = { fontSize: '12px', color: '#999999', margin: '24px 0 0' }
