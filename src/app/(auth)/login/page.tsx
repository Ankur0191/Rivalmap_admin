import type { Metadata } from "next";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";

import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Administrator sign in" };

type Props = { searchParams: Promise<{ error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { error } = await searchParams;
  const messages: Record<string, string> = {
    "not-authorized": "This account is not registered as an active platform administrator.",
    invalid: "Unable to sign in. Check your credentials and try again.",
    "invite-link-invalid": "This invitation link is invalid, expired or has already been used. Ask a Super Admin to send a new invitation.",
    "email-not-verified": "Verify your email address using the invitation email before continuing.",
    "invite-activation-failed": "Your invitation could not be activated. Contact a Super Admin for assistance.",
  };
  const message = error ? messages[error] ?? null : null;

  return <div className="signin">
    <Box sx={{width:"100%",maxWidth:410}}>
      <Card>
        <CardContent sx={{p:{xs:3,sm:4},"&:last-child":{pb:3}}}>
          <div className="brand"><b>R</b><span>RivalMap <small>Admin</small></span></div>
          <Stack spacing={0.5} sx={{mb:3}}>
            <Typography component="h1" variant="h4">Sign in</Typography>
            <Typography color="text.secondary" variant="body2">Use your platform administrator account.</Typography>
          </Stack>
          <LoginForm errorMessage={message}/>
          <Stack direction="row" spacing={1} sx={{alignItems:"center",justifyContent:"center",mt:3}}>
            <LockRoundedIcon sx={{color:"text.secondary",fontSize:15}}/>
            <Typography color="text.secondary" variant="caption">Customer accounts use a separate sign-in.</Typography>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  </div>;
}
