import Routers from "../routes/Route";
import { SnackbarProvider } from "../contexts/SnackbarContext";
import { ThemeProvider } from "../contexts/ThemeContext";
import { Provider } from "react-redux";
import store, { persistor } from "../store/configureStore";
import { PersistGate } from "redux-persist/integration/react";
import { Suspense } from "react";
import { HashRouter } from "react-router-dom";
import RxSpinner from "../presentation/RxSpinner";
import { checkSessionDay } from "../core/services/session";
function App() {
  return (
    <>
    <ThemeProvider>
    <HashRouter>
    <Suspense fallback={<RxSpinner size={110} color="#fff" />}>
      <Provider store={store}>
        <PersistGate loading={null} persistor={persistor} onBeforeLift={checkSessionDay}>
          <SnackbarProvider>
            <Routers />
          </SnackbarProvider>
        </PersistGate>
      </Provider>
      </Suspense>
      </HashRouter>
    </ThemeProvider>
    </>
  );
}

export default App;
