import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Home from "@/pages/Home";
import NotFound from "@/pages/not-found";
import DealerSkills from "@/pages/DealerSkills";
import ChipCounting from "@/pages/ChipCounting";
import PotPractice from "@/pages/PotPractice";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/dealer-skills" component={DealerSkills} />
      <Route path="/dealer-skills/chip-counting" component={ChipCounting} />
      <Route path="/pot-practice" component={PotPractice} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
