"use client";
import { Component, type ReactNode } from "react";
import { PortfolioSkeleton } from "@/components/ui/Skeletons";

interface Props {
  children: ReactNode;
  recoverAction: () => Promise<ReactNode>;
}
// Nested server components may fail after the layout function has returned.
// Request the fallback only on failure, without serializing a second page.
export default class Recovery extends Component<
  Props,
  { failed: boolean; replacement: ReactNode }
> {
  state = { failed: false, replacement: null };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    void this.props
      .recoverAction()
      .then((replacement) => this.setState({ replacement }))
      .catch(() =>
        this.setState({
          replacement: (
            <p role="alert" className="p-8">
              Portfolio unavailable. Please reload the page.
            </p>
          ),
        }),
      );
  }
  render() {
    return this.state.failed
      ? (this.state.replacement ?? <PortfolioSkeleton />)
      : this.props.children;
  }
}
