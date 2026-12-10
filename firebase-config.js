// ===================================================================
// Configuração do Firebase — projeto da Agenda Studio
// Cole aqui as chaves do seu projeto (Firebase > Configurações do projeto).
// ===================================================================
const firebaseConfig = {
  apiKey: "AIzaSyBl3Is3nSqIDc4I2LvpoyA_cEcLI_N-bA8",
  authDomain: "agenda-studio-401a1.firebaseapp.com",
  projectId: "agenda-studio-401a1",
  storageBucket: "agenda-studio-401a1.firebasestorage.app",
  messagingSenderId: "249476610594",
  appId: "1:249476610594:web:426ca792007deaff93e87b",
};

// ===================================================================
// E-mail de login de cada pessoa (os mesmos cadastrados no Firebase > Authentication).
// Assim, na tela "Quem está usando?", basta tocar no nome e digitar a senha.
// Se deixar vazio, o app pede o e-mail também.
// ===================================================================
const EMAILS = {
  jeferson: "jeff.jrmusic@me.com",
  john: "joaogloria.com@icloud.com",
  umberto: "umbertotavares@me.com",
  vanessa: "vanessa.manhold1@gmail.com",
  gustavo: "",
};
