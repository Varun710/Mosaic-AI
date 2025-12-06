'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Search, Lock, ChevronDown } from 'lucide-react';
import { api } from '@/lib/api';
import { getAuthToken } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

interface Repository {
  id: string;
  name: string;
  fullName: string;
  url: string;
  framework: string;
  language: string;
  updatedAt: string;
  defaultBranch: string;
  private: boolean;
  archived: boolean;
}

const getFrameworkIcon = (framework: string) => {
  switch (framework) {
    case 'nextjs':
      return (
        <div className="w-6 h-6 rounded flex items-center justify-center bg-black">
          <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="currentColor">
            <path d="M11.5725 0c-.1763 0-.3116.0012-.3584.0068a12.785 12.785 0 0 0-.09.0068C7.0638.034 3.7581 1.6799 1.8049 4.3305a11.817 11.817 0 0 0-1.7707 3.1196A12.703 12.703 0 0 0 0 11.393V12.6c.0012.3216.0144.636.042.942.0348.4056.1.8016.1956 1.1856a11.764 11.764 0 0 0 1.7706 3.1196c1.9532 2.6506 5.2589 4.2965 9.1192 4.2965.1764 0 .3117-.0012.3585-.0068a12.785 12.785 0 0 0 .09-.0068c4.0602-.0272 7.3659-1.6731 9.3191-4.3237a11.817 11.817 0 0 0 1.7707-3.1196c.0956-.384.1608-.78.1956-1.1856.0276-.306.0408-.621.042-.942V11.393c-.0012-.3216-.0144-.636-.042-.942a11.93 11.93 0 0 0-.1956-1.1856 11.764 11.764 0 0 0-1.7706-3.1196C18.8355 3.6045 15.5298 1.9586 11.6695 1.9586c-.0324 0-.0648 0-.0972.0004V0zm.3584 1.9582h.048c3.6977 0 6.6826 1.9763 8.4058 5.0374-2.3244-1.325-5.0162-2.0622-7.8708-2.0862-2.8546.024-5.5464.7612-7.8708 2.0862 1.7232-3.0611 4.7081-5.0374 8.4058-5.0374zm-8.751 5.9784a11.28 11.28 0 0 1 1.6248-1.4996c2.0024 1.141 4.2872 1.7766 6.7212 1.8006 2.434-.024 4.7188-.6596 6.7212-1.8006.5444.444 1.062.924 1.5492 1.4362-2.1756 1.2396-4.662 1.9308-7.2704 1.9548-2.6084-.024-5.0948-.7152-7.2704-1.9548a11.28 11.28 0 0 1 1.5492-1.4362zm15.3282 1.227c.3216.444.621.906.8952 1.3836-2.4828 1.4142-5.3188 2.2022-8.3004 2.2262-2.9816-.024-5.8176-.812-8.3004-2.2262.2742-.4776.5736-.9396.8952-1.3836 2.1756 1.2396 4.662 1.9308 7.2704 1.9548 2.6084-.024 5.0948-.7152 7.2704-1.9548zM12.0383 7.8c2.2764 0 4.125 1.8486 4.125 4.125s-1.8486 4.125-4.125 4.125-4.125-1.8486-4.125-4.125 1.8486-4.125 4.125-4.125zm-9.8499 4.47c.024 2.6084.7152 5.0948 1.9548 7.2704a11.28 11.28 0 0 1-1.4362-1.5492c-1.141-2.0024-1.7766-4.2872-1.8006-6.7212.024-2.434.6596-4.7188 1.8006-6.7212.444-.5444.924-1.062 1.4362-1.5492-1.2396 2.1756-1.9308 4.662-1.9548 7.2704zm19.623 7.2704c1.2396-2.1756 1.9308-4.662 1.9548-7.2704-.024-2.6084-.7152-5.0948-1.9548-7.2704.5124.4872.9918.9672 1.4362 1.5492 1.141 2.0024 1.7766 4.2872 1.8006 6.7212-.024 2.434-.6596 4.7188-1.8006 6.7212a11.28 11.28 0 0 1-1.4362 1.5492zm-9.7731 2.7282c2.9816.024 5.8176-.812 8.3004-2.2262a12.03 12.03 0 0 1-.8952 1.3836c-2.1756-1.2396-4.662-1.9308-7.2704-1.9548-2.6084.024-5.0948.7152-7.2704 1.9548a12.03 12.03 0 0 1-.8952-1.3836c2.4828 1.4142 5.3188 2.2022 8.3004 2.2262zm-2.8506-6.7232c0 1.5744 1.2756 2.85 2.85 2.85s2.85-1.2756 2.85-2.85-1.2756-2.85-2.85-2.85-2.85 1.2756-2.85 2.85z"/>
          </svg>
        </div>
      );
    case 'vite':
      return (
        <div className="w-6 h-6 rounded flex items-center justify-center bg-gradient-to-br from-[#646CFF] to-[#FFA723]">
          <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="currentColor">
            <path d="M12 0L1.608 4.8v6.4c0 5.6 2.88 10.88 7.68 13.76L12 24l2.712-1.04c4.8-2.88 7.68-8.16 7.68-13.76V4.8L12 0zm0 2.208l8.8 3.392v6.4c0 4.96-2.56 9.6-6.72 12.16L12 21.6l-2.08-.432c-4.16-2.56-6.72-7.2-6.72-12.16V5.6L12 2.208zm-1.6 4.8v9.984l-4.8-2.4V9.6l4.8 2.4zm3.2 0l4.8-2.4v4.992l-4.8 2.4V7.008z"/>
          </svg>
        </div>
      );
    case 'react':
      return (
        <div className="w-6 h-6 flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-6 h-6 text-[#61DAFB]" fill="currentColor">
            <circle cx="12" cy="12" r="2" fill="currentColor" />
            <ellipse cx="12" cy="12" rx="11" ry="4.2" fill="none" stroke="currentColor" strokeWidth="1" />
            <ellipse cx="12" cy="12" rx="11" ry="4.2" fill="none" stroke="currentColor" strokeWidth="1" transform="rotate(60 12 12)" />
            <ellipse cx="12" cy="12" rx="11" ry="4.2" fill="none" stroke="currentColor" strokeWidth="1" transform="rotate(120 12 12)" />
          </svg>
        </div>
      );
    default:
      return (
        <div className="w-6 h-6 rounded bg-gray-200 flex items-center justify-center">
          <div className="w-4 h-4 rounded bg-gray-400"></div>
        </div>
      );
  }
};

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
};

export default function HomePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Check authentication
  useEffect(() => {
    const token = getAuthToken();
    setIsAuthenticated(!!token);
    if (token) {
      // Fetch user info to get account name
      api
        .get('/api/auth/me')
        .then((res: any) => {
          if (res.user) {
            setSelectedAccount(res.user.username);
          }
        })
        .catch(() => {
          setIsAuthenticated(false);
        });
    }
  }, []);

  // Fetch repositories
  const { data: reposData, isLoading, error } = useQuery<{ repositories: Repository[] }>({
    queryKey: ['github-repositories'],
    queryFn: () => api.get('/api/github/repositories'),
    enabled: isAuthenticated,
  });

  // Import project mutation
  const importMutation = useMutation({
    mutationFn: async (repo: Repository) => {
      console.log('Starting import for repo:', repo.name);
      console.log('Repository details:', {
        name: repo.name,
        url: repo.url,
        defaultBranch: repo.defaultBranch,
        fullRepo: repo,
      });
      
      try {
        const response = await api.post('/api/projects', {
          name: repo.name,
          repoUrl: repo.url,
          repoBranch: repo.defaultBranch,
        });
        console.log('Import API response:', response);
        return response;
      } catch (error: any) {
        console.error('Import API error:', error);
        console.error('Error details:', {
          message: error?.message,
          response: error?.response,
          data: error?.data,
        });
        throw error;
      }
    },
    onSuccess: (data: any) => {
      console.log('Import successful, project created:', data);
      console.log('Project ID:', data?.project?.id);
      console.log('Project status:', data?.project?.status);
      
      // Invalidate projects query cache so list refreshes
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      
      // Small delay to ensure cache invalidation completes
      setTimeout(() => {
        // Redirect to project detail page, with fallback to projects list
        // Even if status is ERROR, still redirect so user can see the project
        if (data?.project?.id) {
          console.log(`Redirecting to project: /projects/${data.project.id} (status: ${data.project.status})`);
          router.push(`/projects/${data.project.id}`);
        } else {
          console.warn('Project created but no ID returned, staying on home page');
          // Stay on home page - projects are visible here
        }
      }, 100);
    },
    onError: (error: any) => {
      console.error('Import failed:', error);
      console.error('Error message:', error?.message);
      console.error('Error response:', error?.response);
      const errorMessage = error?.message || 'Unknown error';
      alert(`Failed to import repository: ${errorMessage}`);
    },
  });

  const filteredRepos = reposData?.repositories?.filter(
    (repo) =>
      repo.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !repo.archived
  ) || [];

  const handleImport = (repo: Repository) => {
    importMutation.mutate(repo);
  };

  const handleGitHubAuth = () => {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    window.location.href = `${API_URL}/api/auth/github`;
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center text-white font-bold">
              M
            </div>
            <span className="text-xl font-semibold">mosaic</span>
          </div>
          {!isAuthenticated && (
            <Button variant="outline" onClick={handleGitHubAuth}>
              Join for free
            </Button>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-8 text-center">
        <h1 className="text-3xl md:text-4xl font-bold mb-2">
          Mosaic AI is the AI IDE for designers.
          <br />
          <span className="text-gray-600 font-normal">
            Modify styles, move elements, and ship changes directly to your codebase.
          </span>
        </h1>
        <div className="mt-6">
          {!isAuthenticated && (
            <>
              <Button size="lg" className="bg-black text-white hover:bg-gray-800 h-12 px-8" onClick={handleGitHubAuth}>
                Try Mosaic AI for free
              </Button>
              <p className="text-xs text-gray-500 mt-2">No credit card required</p>
            </>
          )}
        </div>
      </section>

      {/* Main Import Card */}
      {isAuthenticated && (
        <section className="container mx-auto px-4 pb-12 max-w-4xl">
          <Card className="shadow-lg border-2">
            <CardHeader className="pb-4">
              <CardTitle className="text-xl font-semibold">Import GitHub repository</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Account Selector and Search */}
              <div className="flex gap-3">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="h-10 px-3 gap-2">
                      <Avatar className="w-5 h-5">
                        <AvatarFallback className="bg-gray-800 text-white text-xs">
                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fillRule="evenodd"
                              d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">{selectedAccount || 'Loading...'}</span>
                      <ChevronDown className="w-4 h-4 text-gray-400" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem>
                      <div className="flex items-center gap-2">
                        <Avatar className="w-5 h-5">
                          <AvatarFallback className="bg-gray-800 text-white text-xs">
                            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                              <path
                                fillRule="evenodd"
                                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </AvatarFallback>
                        </Avatar>
                        <span>{selectedAccount || 'Loading...'}</span>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <Input
                    type="text"
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 h-10"
                  />
                </div>
              </div>

              {/* Repository List */}
              {isLoading && (
                <div className="text-center py-8 text-gray-500">
                  <p>Loading repositories...</p>
                </div>
              )}

              {error && (
                <div className="text-center py-8 text-red-500">
                  <p>Failed to load repositories. Please try again.</p>
                </div>
              )}

              {!isLoading && !error && (
                <div className="space-y-1">
                  {filteredRepos.map((repo) => (
                    <div
                      key={repo.id}
                      className="flex items-center justify-between p-4 rounded-lg hover:bg-gray-50 transition-colors border border-transparent hover:border-gray-200 group"
                    >
                      <div className="flex items-center gap-4 flex-1 min-w-0">
                        {getFrameworkIcon(repo.framework)}
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <div className="font-medium text-sm text-gray-900 truncate">{repo.name}</div>
                          {repo.private && (
                            <Lock className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-gray-500 flex-shrink-0 ml-auto mr-4">{formatDate(repo.updatedAt)}</div>
                      </div>
                      <Button
                        size="sm"
                        className="bg-blue-600 hover:bg-blue-700 text-white flex-shrink-0"
                        onClick={() => {
                          console.log('Importing repo:', repo);
                          handleImport(repo);
                        }}
                        disabled={importMutation.isPending}
                      >
                        {importMutation.isPending ? 'Importing...' : 'Import'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {!isLoading && !error && filteredRepos.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <p>No repositories found</p>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t mt-12">
        <div className="container mx-auto px-4 py-6 text-center text-sm text-gray-500">
          Helping designers and devs ship code at the speed of design
        </div>
      </footer>
    </div>
  );
}
