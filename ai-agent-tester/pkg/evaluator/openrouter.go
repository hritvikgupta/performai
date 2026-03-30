package evaluator

import (
	"ai-agent-tester/pkg/types"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// OpenRouterClient communicates with OpenRouter API
type OpenRouterClient struct {
	apiKey     string
	httpClient *http.Client
	model      string
}

// NewOpenRouterClient creates an evaluator client
func NewOpenRouterClient(apiKey string, model string) *OpenRouterClient {
	if model == "" {
		model = "anthropic/claude-sonnet-4"
	}
	return &OpenRouterClient{
		apiKey: apiKey,
		httpClient: &http.Client{
			Timeout: 180 * time.Second,
		},
		model: model,
	}
}

// ChatCompletionRequest is the request body for OpenRouter
type ChatCompletionRequest struct {
	Model      string            `json:"model"`
	Messages   []types.Message   `json:"messages"`
	Tools      []types.LLMToolDef `json:"tools,omitempty"`
	ToolChoice interface{}       `json:"tool_choice,omitempty"`
}

// ChatCompletionResponse is the response from OpenRouter
type ChatCompletionResponse struct {
	ID      string `json:"id"`
	Choices []struct {
		Index        int           `json:"index"`
		Message      types.Message `json:"message"`
		FinishReason string        `json:"finish_reason"`
	} `json:"choices"`
}

// ChatCompletion calls OpenRouter with messages and tools
func (c *OpenRouterClient) ChatCompletion(messages []types.Message, tools []types.LLMToolDef) (*types.Message, error) {
	if c.apiKey == "" {
		return nil, fmt.Errorf("OpenRouter API key not configured")
	}

	reqBody := ChatCompletionRequest{
		Model:    c.model,
		Messages: messages,
	}

	if len(tools) > 0 {
		reqBody.Tools = tools
		reqBody.ToolChoice = "auto"
	}

	data, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}

	httpReq, err := http.NewRequest("POST", "https://openrouter.ai/api/v1/chat/completions", bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}

	httpReq.Header.Set("Authorization", "Bearer "+c.apiKey)
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("HTTP-Referer", "https://ai-agent-tester.local")
	httpReq.Header.Set("X-OpenRouter-Title", "AI Agent Tester")

	resp, err := c.httpClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("OpenRouter request failed: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("OpenRouter error %d: %s", resp.StatusCode, string(body))
	}

	var apiResp ChatCompletionResponse
	if err := json.Unmarshal(body, &apiResp); err != nil {
		return nil, fmt.Errorf("parse response: %w (body: %s)", err, string(body))
	}

	if len(apiResp.Choices) == 0 {
		return nil, fmt.Errorf("no choices in OpenRouter response")
	}

	return &apiResp.Choices[0].Message, nil
}

// GetModel returns the configured model name
func (c *OpenRouterClient) GetModel() string {
	return c.model
}
