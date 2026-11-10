"use client";
import { Alert, Box, Button, Stack, TextField } from "@mui/material";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import { signIn } from "./actions";
export function LoginForm({errorMessage}:{errorMessage:string|null}){
 return <Box component="form" action={signIn}><Stack spacing={2}>
  {errorMessage?<Alert severity="error">{errorMessage}</Alert>:null}
  <TextField fullWidth required autoComplete="username" label="Administrator email" name="email" type="email"/>
  <TextField fullWidth required autoComplete="current-password" label="Password" name="password" type="password"/>
  <Button fullWidth type="submit" variant="contained" size="large" endIcon={<LoginRoundedIcon/>}>Sign in securely</Button>
 </Stack></Box>
}