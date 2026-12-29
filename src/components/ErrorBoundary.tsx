import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let displayMessage = 'کێشەیەک ڕوویدا لە کاتی کردنەوەی ئەپەکەدا.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        if (parsed.error.toLowerCase().includes('quota')) {
          displayMessage = 'سنووری ڕۆژانەی بنکەدراوە تێپەڕیوە. تکایە سبەینێ دووبارە هەوڵ بدەرەوە.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          displayMessage = 'مۆڵەتت نییە بۆ ئەم کردارە. تکایە بە هەژماری گووگڵ بچۆ ژوورەوە.';
        } else {
          displayMessage = parsed.error;
        }
      }
    } catch {
      if (error.message) displayMessage = error.message;
    }
    return { hasError: true, message: displayMessage };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090909] text-white flex items-center justify-center p-6" dir="rtl">
          <div className="max-w-md w-full bg-[#121210] border border-[#2E2E28] p-8 space-y-5">
            <h1 className="text-2xl font-bold text-white">
              نەتوانرا داواکارییەکە جێبەجێ بکرێت
            </h1>
            <p className="text-sm text-[#C4C4BC] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#FACC15] text-black text-sm font-bold hover:bg-[#FDE047] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              <span>دووبارە بارکردنەوە</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
