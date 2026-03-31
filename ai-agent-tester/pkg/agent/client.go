package agent

import (
	"ai-agent-tester/pkg/types"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"time"
)

func traceLinkDebugEnabled() bool {
	return os.Getenv("THEFORGE_DEBUG_TRACE_LINK") == "1"
}

// Client talks to the agent being tested
type Client struct {
	baseURL    string
	httpClient *http.Client
}

// NewClient creates a client for an agent
func NewClient(agentURL string) *Client {
	return &Client{
		baseURL: agentURL,
		httpClient: &http.Client{
			Timeout: 120 * time.Second,
		},
	}
}

// Discover probes the target agent to learn its capabilities
func (c *Client) Discover() (*types.AgentCapabilities, error) {
	caps := &types.AgentCapabilities{}

	// Try SDK manifest first (/__tester__/manifest) — gives us everything
	manifestResp, err := c.httpClient.Get(c.baseURL + "/__tester__/manifest")
	if err == nil && manifestResp.StatusCode == http.StatusOK {
		body, readErr := io.ReadAll(manifestResp.Body)
		manifestResp.Body.Close()
		if readErr == nil {
			var manifest types.AgentManifest
			if json.Unmarshal(body, &manifest) == nil {
				caps.HasManifest = true
				caps.Manifest = &manifest
				caps.Health = types.AgentHealthInfo{
					Status: "healthy",
					Agent:  manifest.AgentName,
					Model:  manifest.Model,
				}
				caps.HasHealth = true
				for _, t := range manifest.Tools {
					caps.Tools = append(caps.Tools, types.AgentTool{
						Name:        t.Name,
						Description: t.Description,
						Parameters:  t.Parameters,
					})
				}
				caps.HasTools = len(caps.Tools) > 0
				return caps, nil
			}
		}
	}

	// Fallback: Try GET /health
	healthResp, err := c.httpClient.Get(c.baseURL + "/health")
	if err == nil && healthResp.StatusCode == http.StatusOK {
		body, readErr := io.ReadAll(healthResp.Body)
		healthResp.Body.Close()
		if readErr == nil {
			var health types.AgentHealthInfo
			if json.Unmarshal(body, &health) == nil {
				caps.Health = health
				caps.HasHealth = true
			}
		}
	}

	// Fallback: Try GET /tools
	toolsResp, err := c.httpClient.Get(c.baseURL + "/tools")
	if err == nil && toolsResp.StatusCode == http.StatusOK {
		body, readErr := io.ReadAll(toolsResp.Body)
		toolsResp.Body.Close()
		if readErr == nil {
			caps.Tools = parseToolDefinitions(body)
			caps.HasTools = len(caps.Tools) > 0
		}
	}

	return caps, nil
}

// parseToolDefinitions handles multiple tool definition formats
func parseToolDefinitions(body []byte) []types.AgentTool {
	var tools []types.AgentTool

	// Try OpenAI function-calling format
	var openAIFormat []struct {
		Type     string `json:"type"`
		Function struct {
			Name        string                 `json:"name"`
			Description string                 `json:"description"`
			Parameters  map[string]interface{} `json:"parameters"`
		} `json:"function"`
	}
	if err := json.Unmarshal(body, &openAIFormat); err == nil && len(openAIFormat) > 0 {
		for _, t := range openAIFormat {
			if t.Function.Name != "" {
				tools = append(tools, types.AgentTool{
					Name:        t.Function.Name,
					Description: t.Function.Description,
					Parameters:  t.Function.Parameters,
				})
			}
		}
		if len(tools) > 0 {
			return tools
		}
	}

	// Try plain format
	if err := json.Unmarshal(body, &tools); err == nil && len(tools) > 0 {
		return tools
	}

	// Try map format
	var mapFormat map[string]struct {
		Description string                 `json:"description"`
		Parameters  map[string]interface{} `json:"parameters"`
	}
	if err := json.Unmarshal(body, &mapFormat); err == nil && len(mapFormat) > 0 {
		for name, def := range mapFormat {
			tools = append(tools, types.AgentTool{
				Name:        name,
				Description: def.Description,
				Parameters:  def.Parameters,
			})
		}
		return tools
	}

	return tools
}

// SendMessage sends a message to the agent and returns its response
func (c *Client) SendMessage(msg string, context map[string]interface{}) (*types.AgentResponse, error) {
	req := types.AgentRequest{
		Message: msg,
		Context: context,
	}

	data, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}

	resp, err := c.httpClient.Post(
		c.baseURL+"/chat",
		"application/json",
		bytes.NewReader(data),
	)
	if err != nil {
		return nil, fmt.Errorf("send to agent: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("agent error %d: %s", resp.StatusCode, string(body))
	}

	var agentResp types.AgentResponse
	if err := json.Unmarshal(body, &agentResp); err != nil {
		return nil, fmt.Errorf("parse response: %w", err)
	}

	if traceLinkDebugEnabled() {
		toolNames := make([]string, 0, len(agentResp.ToolCalls))
		for _, tc := range agentResp.ToolCalls {
			toolNames = append(toolNames, tc.Tool)
		}
		log.Printf("[trace-link] go.client parsed response: trace_id=%q tool_calls=%d tools=%v", agentResp.TraceID, len(agentResp.ToolCalls), toolNames)
	}

	return &agentResp, nil
}
