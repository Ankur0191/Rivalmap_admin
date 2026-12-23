"use client";
import { Alert, Box, Button, Stack, TextField } from "@mui/material";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import { useFormStatus } from "react-dom";
import { signIn } from "./actions";
function Submit() {
  const {pending} = useFormStatus();
  return <Button fullWidth type="submit" variant="contained" size="large" disabled={pending} endIcon={<LoginRoundedIcon/>}>
    {pending ? "Signing in…" : "Sign in"}
  </Button>;
}

export function LoginForm({errorMessage}:{errorMessage:string|null}){
 return <Box component="form" action={signIn}><Stack spacing={2}>
  {errorMessage?<Alert severity="error">{errorMessage}</Alert>:null}
  <TextField size="medium" fullWidth required autoComplete="username" label="Administrator email" name="email" type="email"/>
  <TextField size="medium" fullWidth required autoComplete="current-password" label="Password" name="password" type="password"/>
  <Submit/>
 </Stack></Box>
}
